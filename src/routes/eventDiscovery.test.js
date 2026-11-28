import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../app.js';
import { getDb, runMigrations } from '../db/db.js';
const dir = mkdtempSync(join(tmpdir(), 'discovery-http-')); process.env.DB_PATH = join(dir, 'test.sqlite');
runMigrations(); const db = getDb(); const server = createApp().listen(0); const base = `http://localhost:${server.address().port}`;
after(async () => { await new Promise(resolve => server.close(resolve)); db.close(); rmSync(dir, { recursive: true, force: true }); });
async function account(email) {
  const response = await fetch(base + '/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'password123', name: 'Student <safe>' }) });
  assert.equal(response.status, 201); return { user: (await response.json()).user, cookie: response.headers.get('set-cookie').split(';')[0] };
}
const get = (path, cookie, extra = {}) => fetch(base + path, { headers: { ...(cookie ? { Cookie: cookie } : {}), ...extra } });

test('[AC-40] HTTP discovery composes filters, keeps session registration flags and rejects malformed query shapes', async () => {
  const first = await account('discovery-owner@example.com'), other = await account('discovery-other@example.com');
  const id = db.prepare('INSERT INTO events(title,description,date,location,capacity,organizer_id) VALUES(?,?,?,?,?,?)').run('Robotics C++ & AI', 'Circuits', '2035-01-01T12:00:00Z', 'Lab 301', 2, first.user.id).lastInsertRowid;
  db.prepare('INSERT INTO registrations(user_id,event_id) VALUES(?,?)').run(other.user.id, id);
  const path = '/api/events?q=' + encodeURIComponent('C++ & AI') + '&status=available';
  let response = await get(path); assert.equal(response.status, 200); assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual((await response.json()).map(row => row.id), [id]);
  response = await get(path + '&view=registered', other.cookie); const rows = await response.json(); assert.equal(rows.length, 1); assert.equal(rows[0].is_registered, true);
  assert.equal((await (await get(path + '&view=registered', first.cookie)).json()).length, 0);
  response = await get(path + '&view=organized&userId=' + first.user.id, other.cookie); assert.deepEqual(await response.json(), []);
  assert.equal((await get('/api/events?view=organized', null, { 'x-user-id': String(first.user.id) })).status, 401);
  for (const query of ['q=a&q=b', 'status=bad', 'view=bad', 'q=' + 'a'.repeat(121), 'status=all&status=past']) assert.equal((await get('/api/events?' + query, first.cookie)).status, 400);
  assert.deepEqual(await (await get('/api/events?q=' + encodeURIComponent("%' OR 1=1 --"))).json(), []);
});

test('[AC-41] HTTP roster enforces session ownership despite forged IDs, returns minimal private no-store pages and preserves existing rows', async () => {
  const owner = await account('roster-owner@example.com'), other = await account('roster-other@example.com');
  const id = db.prepare('INSERT INTO events(title,date,capacity,organizer_id) VALUES(?,?,?,?)').run('Roster', '2035-01-01T12:00:00Z', 5, owner.user.id).lastInsertRowid;
  db.prepare('INSERT INTO registrations(user_id,event_id) VALUES(?,?)').run(other.user.id, id);
  const path = `/api/events/${id}/attendees`;
  assert.equal((await get(path)).status, 401);
  assert.equal((await get(path + '?userId=' + owner.user.id, other.cookie, { 'x-user-id': String(owner.user.id) })).status, 403);
  const response = await get(path, owner.cookie); assert.equal(response.status, 200); assert.equal(response.headers.get('cache-control'), 'private, no-store');
  const data = await response.json(); assert.equal(data.total, 1); assert.equal(data.attendees[0].name, 'Student <safe>');
  assert.doesNotMatch(JSON.stringify(data), /example.com|password|google|user_id/);
  for (const query of ['offset=-1', 'offset=abc', 'offset=0&offset=50', 'offset=1.5']) assert.equal((await get(path + '?' + query, owner.cookie)).status, 400);
  assert.equal((await get('/api/events/no/attendees', owner.cookie)).status, 400);
  assert.equal((await get('/api/events/999999/attendees', owner.cookie)).status, 404);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM registrations WHERE event_id=?').get(id).n, 1);
  db.exec('BEGIN; ALTER TABLE registrations RENAME TO unavailable_registrations;');
  try {
    const failed = await get(path, owner.cookie); assert.equal(failed.status, 500); assert.equal((await failed.json()).error, 'Could not load attendees');
    const failedList = await get('/api/events'); assert.equal(failedList.status, 500); assert.equal((await failedList.json()).error, 'Could not load events');
  } finally { db.exec('ROLLBACK'); }
});
