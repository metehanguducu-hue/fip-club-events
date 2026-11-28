import { verifiedUniversityFixture } from '../test/university-fixture.js';
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../app.js';
import { getDb, runMigrations } from '../db/db.js';

const directory = mkdtempSync(join(tmpdir(), 'club-registration-cancel-api-'));
process.env.DB_PATH = join(directory, 'test.sqlite');
runMigrations();
const db = getDb();
const server = createApp().listen(0);
const base = `http://localhost:${server.address().port}`;
after(async () => {
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  db.close(); rmSync(directory, { recursive: true, force: true });
});
async function request(route, method, body, cookie, headers = {}) {
  return fetch(`${base}${route}`, { method, headers: { 'Content-Type': 'application/json',
    ...(cookie ? { Cookie: cookie } : {}), ...headers }, ...(body ? { body: JSON.stringify(body) } : {}) });
}
async function account(email) {
  const response = await request('/auth/register', 'POST', { email, password: 'password123' });
  assert.equal(response.status, 201);
  const user = (await response.json()).user; verifiedUniversityFixture(db, user.id);
  return { user, cookie: response.headers.get('set-cookie').split(';')[0] };
}
const addEvent = (owner, remainingHours = 48, capacity = 2) =>
  db.prepare('INSERT INTO events (title, date, location, capacity, organizer_id) VALUES (?, ?, ?, ?, ?)')
    .run('HTTP cancellation workshop', new Date(Date.now() + remainingHours * 3600000).toISOString(), 'Lab 302', capacity, owner).lastInsertRowid;
const count = id => db.prepare('SELECT count(*) AS n FROM registrations WHERE event_id = ?').get(id).n;

// Each endpoint operation uses actual Passport sessions and the shared service.
test('[AC-6] [AC-31] HTTP cancellation requires a session and ignores forged user IDs/emails', async () => {
  const first = await account('cancel-api-first@example.com');
  const second = await account('cancel-api-second@example.com');
  const id = addEvent(first.user.id);
  assert.equal((await request(`/api/events/${id}/register`, 'POST', {}, first.cookie)).status, 201);
  assert.equal((await request(`/api/events/${id}/register`, 'POST', {}, second.cookie)).status, 201);
  const url = `/api/events/${id}/registration`;
  const forged = { userId: first.user.id, demoEmail: first.user.email };
  const anonymous = await request(url, 'DELETE', forged, null, { 'x-user-id': String(first.user.id), 'x-demo-email': first.user.email });
  assert.equal(anonymous.status, 401);
  assert.equal(count(id), 2);
  const success = await request(url, 'DELETE', forged, second.cookie);
  assert.equal(success.status, 200);
  assert.equal((await success.json()).success, true);
  assert.deepEqual(db.prepare('SELECT user_id FROM registrations WHERE event_id = ?').all(id).map(row => row.user_id), [first.user.id]);
  assert.equal(count(id), 1);
  const repeated = await request(url, 'DELETE', forged, second.cookie);
  assert.equal(repeated.status, 404);
  assert.equal(count(id), 1);
});

test('[AC-6] Cancellation opens capacity to another student and persists after logout/login', async () => {
  const first = await account('cancel-api-capacity@example.com');
  const second = await account('cancel-api-replacement@example.com');
  const id = addEvent(first.user.id, 48, 1);
  await request(`/api/events/${id}/register`, 'POST', {}, first.cookie);
  assert.equal((await request(`/api/events/${id}/register`, 'POST', {}, second.cookie)).status, 409);
  const before = await (await fetch(`${base}/api/events`, { headers: { Cookie: first.cookie } })).json();
  assert.equal(before.find(row => row.id === id).can_cancel_registration, true);
  const response = await request(`/api/events/${id}/registration`, 'DELETE', {}, first.cookie);
  assert.equal(response.status, 200);
  assert.equal(count(id), 0);
  const existingEvent = db.prepare('SELECT id, capacity, cancelled_at FROM events WHERE id = ?').get(id);
  assert.equal(existingEvent.capacity, 1);
  assert.equal(existingEvent.cancelled_at, null);
  assert.equal((await request(`/api/events/${id}/register`, 'POST', {}, second.cookie)).status, 201);
  assert.equal(count(id), 1);
  await request('/auth/logout', 'POST', {}, first.cookie);
  assert.equal((await request(`/api/events/${id}/registration`, 'DELETE', {}, first.cookie)).status, 401);
  const login = await request('/auth/login', 'POST', { email: first.user.email, password: 'password123' });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const list = await (await fetch(`${base}/api/events`, { headers: { Cookie: cookie } })).json();
  const row = list.find(event => event.id === id);
  assert.equal(row.is_registered, false);
  assert.equal(row.can_cancel_registration, false);
  assert.equal(row.registration_cancellation_deadline, null);
  assert.equal(row.registration_count, 1);
});

test('[AC-6] Late, started, cancelled, invalid and missing-event requests return readable errors without deleting rows', async () => {
  const first = await account('cancel-api-closed@example.com');
  const second = await account('cancel-api-unregistered@example.com');
  for (const hours of [23, 0, -1]) {
    const id = addEvent(first.user.id);
    assert.equal((await request(`/api/events/${id}/register`, 'POST', {}, first.cookie)).status, 201);
    // The event becomes started after valid registration; cancellation must still preserve it.
    db.prepare('UPDATE events SET date = ? WHERE id = ?')
      .run(new Date(Date.now() + hours * 3600000).toISOString(), id);
    const response = await request(`/api/events/${id}/registration`, 'DELETE', {}, first.cookie);
    assert.equal(response.status, 409);
    assert.ok((await response.json()).error.includes('24 hours'));
    assert.equal(count(id), 1);
    const list = await (await fetch(`${base}/api/events`, { headers: { Cookie: first.cookie } })).json();
    assert.equal(list.find(row => row.id === id).can_cancel_registration, false);
  }
  const id = addEvent(first.user.id);
  await request(`/api/events/${id}/register`, 'POST', {}, first.cookie);
  assert.equal((await request(`/api/events/${id}/registration`, 'DELETE', {}, second.cookie)).status, 404);
  db.prepare('UPDATE events SET cancelled_at = ? WHERE id = ?').run(new Date().toISOString(), id);
  assert.equal((await request(`/api/events/${id}/registration`, 'DELETE', {}, first.cookie)).status, 409);
  assert.equal(count(id), 1);
  for (const invalid of ['not-an-id', '0', '-1', '1.5']) {
    const response = await request(`/api/events/${invalid}/registration`, 'DELETE', {}, first.cookie);
    assert.equal(response.status, 400);
    assert.equal(typeof (await response.json()).error, 'string');
  }
  assert.equal((await request('/api/events/99999999/registration', 'DELETE', {}, first.cookie)).status, 404);
});

test('[AC-6] Concurrent repeated cancellation removes one row and never affects other attendees', async () => {
  const first = await account('cancel-api-race@example.com');
  const second = await account('cancel-api-race-other@example.com');
  const id = addEvent(first.user.id);
  await request(`/api/events/${id}/register`, 'POST', {}, first.cookie);
  await request(`/api/events/${id}/register`, 'POST', {}, second.cookie);
  const responses = await Promise.all([
    request(`/api/events/${id}/registration`, 'DELETE', {}, first.cookie),
    request(`/api/events/${id}/registration`, 'DELETE', {}, first.cookie)
  ]);
  assert.deepEqual(responses.map(response => response.status).sort(), [200, 404]);
  assert.equal(count(id), 1);
  assert.deepEqual(db.prepare('SELECT user_id FROM registrations WHERE event_id = ?').all(id).map(row => row.user_id), [second.user.id]);
});
