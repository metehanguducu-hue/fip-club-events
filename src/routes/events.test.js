import { verifiedUniversityFixture } from '../test/university-fixture.js';
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../app.js';
import { getDb, runMigrations } from '../db/db.js';

const directory = mkdtempSync(join(tmpdir(), 'club-events-api-'));
process.env.DB_PATH = join(directory, 'test.sqlite');
runMigrations();
const db = getDb();
const server = createApp().listen(0);
const baseUrl = `http://localhost:${server.address().port}`;
after(async () => {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  db.close(); rmSync(directory, { recursive: true, force: true });
});
async function post(route, body, cookie, headers = {}) {
  const response = await fetch(`${baseUrl}${route}`, { method: 'POST', headers: {
    'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...headers
  }, body: JSON.stringify(body || {}) });
  if (route === '/auth/register' && response.ok) verifiedUniversityFixture(db, (await response.clone().json()).user.id);
  return response;
}

test('[AC-1] [AC-2] [AC-9] [AC-17] Registration uses the session, rejects duplicates, and enforces capacity', async () => {
  const first = await post('/auth/register', { email: 'apitest1@uni.bg', password: 'password123', name: 'Student One' });
  const second = await post('/auth/register', { email: 'apitest2@uni.bg', password: 'password123', name: 'Student Two' });
  assert.equal(first.status, 201); assert.equal(second.status, 201);
  const user1 = (await first.json()).user;
  const user2 = (await second.json()).user;
  const cookie1 = first.headers.get('set-cookie').split(';')[0];
  const cookie2 = second.headers.get('set-cookie').split(';')[0];
  const event = db.prepare('INSERT INTO events (title, date, capacity, organizer_id) VALUES (?, ?, ?, ?)')
    .run('API Test Event', new Date(Date.now() + 7 * 86400000).toISOString(), 1, user1.id);
  const route = `/api/events/${event.lastInsertRowid}/register`;
  for (const [body, headers] of [[{}, {}], [{ demoEmail: user1.email, userId: user1.id }, { 'x-user-id': String(user1.id), 'x-demo-email': user1.email }]]) {
    const response = await post(route, body, null, headers);
    assert.equal(response.status, 401, 'Anonymous and spoofed demo credentials must fail');
    assert.ok((await response.json()).error);
  }
  const success = await post(route, { userId: user2.id, demoEmail: user2.email }, cookie1);
  assert.equal(success.status, 201);
  assert.equal((await success.json()).success, true);
  const rows = db.prepare('SELECT user_id FROM registrations WHERE event_id = ?').all(event.lastInsertRowid);
  assert.deepEqual(rows.map((row) => row.user_id), [user1.id], 'Session user wins over a spoofed body');
  const duplicate = await post(route, {}, cookie1);
  assert.equal(duplicate.status, 409);
  assert.equal((await duplicate.json()).error, 'Already registered for this event');
  const full = await post(route, {}, cookie2);
  assert.equal(full.status, 409);
  assert.equal((await full.json()).error, 'This event is full');
  assert.equal(db.prepare('SELECT count(*) AS count FROM registrations WHERE event_id = ?').get(event.lastInsertRowid).count, 1);
  assert.equal((await post('/auth/logout', {}, cookie1)).status, 200);
  assert.equal((await post(route, {}, cookie1)).status, 401);
});

test('[AC-19] Event list returns only the session user registration state, including after login/logout', async () => {
  const account = { email: 'status-owner@example.com', password: 'password123' };
  const response = await post('/auth/register', account);
  assert.equal(response.status, 201);
  const user = (await response.json()).user;
  const ownerCookie = response.headers.get('set-cookie').split(';')[0];
  const other = await post('/auth/register', { email: 'status-other@example.com', password: 'password123' });
  const otherCookie = other.headers.get('set-cookie').split(';')[0];
  const event = db.prepare('INSERT INTO events (title, date, capacity, organizer_id) VALUES (?, ?, ?, ?)')
    .run('Status Test Event', new Date(Date.now() + 7 * 86400000).toISOString(), 1, user.id);
  const eventId = event.lastInsertRowid;
  const listEvent = async (sessionCookie, query = '') => {
    const response = await fetch(`${baseUrl}/api/events${query}`, { headers: sessionCookie ? { Cookie: sessionCookie } : {} });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    const data = await response.json();
    return data.find((item) => item.id === eventId);
  };
  assert.equal((await listEvent(ownerCookie)).is_registered, false);
  assert.equal((await post(`/api/events/${eventId}/register`, {}, ownerCookie)).status, 201);
  const registered = await listEvent(ownerCookie);
  assert.equal(registered.is_registered, true);
  assert.equal(registered.registration_count, 1);
  assert.equal(registered.capacity, 1);
  assert.equal((await listEvent()).is_registered, false);
  assert.equal((await listEvent(otherCookie)).is_registered, false);
  assert.equal((await listEvent(otherCookie, `?userId=${user.id}`)).is_registered, false);
  assert.equal((await post('/auth/logout', {}, ownerCookie)).status, 200);
  assert.equal((await listEvent(ownerCookie)).is_registered, false);
  const login = await post('/auth/login', account);
  assert.equal(login.status, 200);
  const restoredCookie = login.headers.get('set-cookie').split(';')[0];
  assert.equal((await listEvent(restoredCookie)).is_registered, true);
});

test('[AC-3] [AC-21] Authenticated event creation saves the session owner and appears in the public list', async () => {
  const body = { title: 'Created through API', description: 'Test description', location: 'Lab 401', capacity: 25,
    date: new Date(Date.now() + 7 * 86400000).toISOString(), organizer_id: 999999, userId: 999999 };
  const before = db.prepare('SELECT count(*) AS n FROM events').get().n;
  const anonymous = await post('/api/events', body, null, { 'x-user-id': '1', 'x-demo-email': 'student1@uni.bg' });
  assert.equal(anonymous.status, 401);
  assert.equal(db.prepare('SELECT count(*) AS n FROM events').get().n, before);
  const account = await post('/auth/register', { email: 'create-api@example.com', password: 'password123' });
  const user = (await account.json()).user;
  const cookie = account.headers.get('set-cookie').split(';')[0];
  const created = await post('/api/events', body, cookie);
  assert.equal(created.status, 201);
  const event = (await created.json()).event;
  assert.equal(event.organizer_id, user.id);
  assert.equal(event.registration_count, 0);
  assert.equal(event.title, body.title);
  assert.equal(event.date, body.date);
  const list = await (await fetch(`${baseUrl}/api/events`)).json();
  assert.equal(list.find(row => row.id === event.id).title, body.title);
  const detail = await (await fetch(`${baseUrl}/api/events/${event.id}`)).json();
  assert.equal(detail.organizer_id, user.id);
  const register = await post(`/api/events/${event.id}/register`, {}, cookie);
  assert.equal(register.status, 201);
});

test('[AC-20] Invalid HTTP creation inputs return readable JSON and never create rows', async () => {
  const account = await post('/auth/register', { email: 'create-invalid@example.com', password: 'password123' });
  const cookie = account.headers.get('set-cookie').split(';')[0];
  const valid = { title: 'Validation Test', location: 'Campus', date: new Date(Date.now() + 86400000).toISOString(), capacity: 5 };
  const before = db.prepare('SELECT count(*) AS n FROM events').get().n;
  for (const body of [{}, { ...valid, capacity: 0 }, { ...valid, title: {} }, { ...valid, date: '2020-01-01T00:00:00Z' }]) {
    const result = await post('/api/events', body, cookie);
    assert.equal(result.status, 400);
    assert.equal(typeof (await result.json()).error, 'string');
  }
  assert.equal(db.prepare('SELECT count(*) AS n FROM events').get().n, before);
});

async function patch(route, body, cookie) {
  return fetch(`${baseUrl}${route}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify(body) });
}

test('[AC-22] [AC-23] [AC-24] API edit enforces ownership and capacity, preserving organizer identity', async () => {
  const first = await post('/auth/register', { email: 'manage-owner@example.com', password: 'password123' });
  const owner = (await first.json()).user;
  const ownerCookie = first.headers.get('set-cookie').split(';')[0];
  const second = await post('/auth/register', { email: 'manage-other@example.com', password: 'password123' });
  const other = (await second.json()).user;
  const otherCookie = second.headers.get('set-cookie').split(';')[0];
  const creation = await post('/api/events', { title: 'Managed Event', description: '', date: new Date(Date.now() + 7 * 86400000).toISOString(), location: 'Lab', capacity: 10 }, ownerCookie);
  const event = (await creation.json()).event;
  const route = `/api/events/${event.id}`;
  assert.equal((await patch(route, { title: 'Anonymous' })).status, 401);
  assert.equal((await patch(route, { title: 'Other edit', organizer_id: other.id }, otherCookie)).status, 403);
  assert.equal((await post(`${route}/cancel`, {}, otherCookie)).status, 403);
  assert.equal((await post(`${route}/cancel`, {})).status, 401);
  assert.equal((await post(`${route}/register`, {}, ownerCookie)).status, 201);
  assert.equal((await post(`${route}/register`, {}, otherCookie)).status, 201);
  assert.equal((await patch(route, { capacity: 1 }, ownerCookie)).status, 409);
  assert.equal((await patch(route, { title: '' }, ownerCookie)).status, 400);
  assert.equal((await patch('/api/events/99999999', { title: 'Missing' }, ownerCookie)).status, 404);
  assert.equal((await patch('/api/events/not-an-id', { title: 'Bad ID' }, ownerCookie)).status, 400);
  const result = await patch(route, { title: 'Edited Event', capacity: 2, organizer_id: other.id }, ownerCookie);
  assert.equal(result.status, 200);
  const updated = (await result.json()).event;
  assert.equal(updated.title, 'Edited Event');
  assert.equal(updated.organizer_id, owner.id);
  assert.equal(updated.registration_count, 2);
});

test('[AC-25] API cancellation persists and closes registration without deleting existing attendance', async () => {
  const login = await post('/auth/login', { email: 'manage-owner@example.com', password: 'password123' });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const event = db.prepare('SELECT id FROM events WHERE title = ?').get('Edited Event');
  const route = `/api/events/${event.id}`;
  const response = await post(`${route}/cancel`, {}, cookie);
  assert.equal(response.status, 200);
  const cancelled = (await response.json()).event;
  assert.ok(cancelled.cancelled_at);
  assert.equal(cancelled.registration_count, 2);
  const repeated = await post(`${route}/cancel`, {}, cookie);
  assert.equal(repeated.status, 200);
  assert.equal((await repeated.json()).event.cancelled_at, cancelled.cancelled_at);
  assert.equal((await patch(route, { title: 'Cannot edit' }, cookie)).status, 409);
  assert.equal((await post(`${route}/register`, {}, cookie)).status, 409);
  const list = await (await fetch(`${baseUrl}/api/events`)).json();
  assert.ok(list.find(row => row.id === event.id).cancelled_at);
  assert.equal(db.prepare('SELECT count(*) AS n FROM registrations WHERE event_id = ?').get(event.id).n, 2);
  const recommendations = await post('/api/recommendations', {});
  const data = await recommendations.json();
  assert.equal(data.fallback, true);
  assert.ok(data.recommendations.every(row => !row.cancelled_at));
});


test('[AC-36] HTTP refuses past/invalid event registration even with a forged future clock; valid future registration still works', async () => {
  const account = await post('/auth/register', { email: 'start-api@example.com', password: 'password123' });
  assert.equal(account.status, 201);
  const user = (await account.json()).user;
  const cookie = account.headers.get('set-cookie').split(';')[0];
  for (const date of ['2000-01-01T12:00:00Z', 'bad-date']) {
    const id = db.prepare('INSERT INTO events(title,date,capacity,organizer_id) VALUES(?,?,?,?)')
      .run('Closed API event', date, 5, user.id).lastInsertRowid;
    const response = await post(`/api/events/${id}/register`, { now: 0, date: '2099-01-01T00:00:00Z' }, cookie);
    assert.equal(response.status, 409);
    assert.match((await response.json()).error, /Registration is closed/);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM registrations WHERE event_id=?').get(id).n, 0);
  }
  const id = db.prepare('INSERT INTO events(title,date,capacity,organizer_id) VALUES(?,?,?,?)')
    .run('Upcoming API event', new Date(Date.now() + 86400000).toISOString(), 5, user.id).lastInsertRowid;
  assert.equal((await post(`/api/events/${id}/register`, {}, cookie)).status, 201);
});
