import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../app.js';
import { getDb, runMigrations } from '../db/db.js';

const directory = mkdtempSync(join(tmpdir(), 'club-recommendations-api-'));
process.env.DB_PATH = join(directory, 'test.sqlite');
runMigrations();
const db = getDb();
const organizer = db.prepare('SELECT id FROM users LIMIT 1').get().id;
const server = createApp().listen(0);
const baseUrl = `http://localhost:${server.address().port}`;
after(async () => {
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  db.close();
  rmSync(directory, { recursive: true, force: true });
});
const post = body => fetch(`${baseUrl}/api/recommendations`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
});

test('[AC-7] [AC-8] [AC-27] HTTP returns only upcoming available database events, with safe fallback and no raw text', async () => {
  const insert = db.prepare('INSERT INTO events (title, date, capacity, organizer_id) VALUES (?, ?, ?, ?)');
  const date = new Date(Date.now() + 86400000).toISOString();
  const valid = insert.run('Upcoming coding workshop', date, 3, organizer).lastInsertRowid;
  const full = insert.run('Full workshop', date, 1, organizer).lastInsertRowid;
  db.prepare('INSERT INTO registrations (user_id, event_id) VALUES (?, ?)').run(organizer, full);
  const cancelled = insert.run('Cancelled workshop', date, 3, organizer).lastInsertRowid;
  db.prepare('UPDATE events SET cancelled_at = ? WHERE id = ?').run(new Date().toISOString(), cancelled);
  insert.run('Past workshop', '2000-01-01T10:00:00Z', 5, organizer);
  const response = await post({ userContext: { interests: ['coding'], email: 'ignored@example.com' } });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  const data = await response.json();
  assert.equal(data.fallback, true);
  assert.deepEqual(data.recommendations.map(row => row.id), [valid]);
  assert.equal(typeof data.recommendations[0].reason, 'string');
  assert.equal(Object.hasOwn(data, 'raw'), false);
  assert.equal(Object.hasOwn(data, 'error'), false);
});

test('[AC-7] Invalid interests return JSON 400 without invoking a model', async () => {
  for (const userContext of ['coding', [], { interests: 'coding' }, { interests: [false] },
    { interests: Array(7).fill('AI') }]) {
    const response = await post({ userContext });
    assert.equal(response.status, 400);
    assert.equal(typeof (await response.json()).error, 'string');
  }
});

test('[AC-7] [AC-29] HTTP empty state does not invent recommendations when nothing is upcoming', async () => {
  db.prepare('UPDATE events SET cancelled_at = ?').run(new Date().toISOString());
  const response = await post({});
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { recommendations: [], fallback: false });
});
