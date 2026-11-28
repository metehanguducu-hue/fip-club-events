import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { filterEvents } from './eventDiscoveryService.js';
import { getEventsForUser, getEventAttendees, cancelEventRegistration } from './eventService.js';
import { getDb, runMigrations } from '../db/db.js';

const NOW = Date.parse('2030-01-01T12:00:00Z');
const sample = (id, extra = {}) => ({ id, title: 'Robotics workshop', description: 'Circuits and coding', location: 'Lab 301',
  date: new Date(NOW + 86400000).toISOString(), capacity: 2, registration_count: 0, cancelled_at: null,
  organizer_id: 7, is_registered: false, ...extra });
const rows = [sample(1, { is_registered: true }), sample(2, { registration_count: 2, organizer_id: 8 }),
  sample(3, { date: new Date(NOW).toISOString() }), sample(4, { date: 'bad' }),
  sample(5, { cancelled_at: 'cancelled', is_registered: true }),
  sample(6, { title: 'Art', description: null, location: null, organizer_id: null, date: new Date(NOW - 1).toISOString() })];
const ids = values => values.map(row => row.id);

test('[AC-40] Discovery combines literal normalized search, time/capacity status and personal filters without reordering', () => {
  for (const [status, expected] of Object.entries({ all: [1,2,3,4,5,6], upcoming: [1,2], available: [1], full: [2], past: [3,6], cancelled: [5] })) {
    assert.deepEqual(ids(filterEvents(rows, { status }, null, NOW)), expected);
  }
  assert.deepEqual(ids(filterEvents(rows, { q: '  ＲＯＢＯＴＩＣＳ  ', status: 'upcoming', view: 'registered' }, 7, NOW)), [1]);
  assert.deepEqual(ids(filterEvents(rows, { q: 'CIRCUITS', view: 'organized' }, 7, NOW)), [1,3,4,5]);
  assert.deepEqual(ids(filterEvents(rows, { q: 'Lab 301' }, null, NOW)), [1,2,3,4,5]);
  for (const q of ['absent', "%'; DROP TABLE events; --", '<img src=x>', '%', '_']) assert.deepEqual(filterEvents(rows, { q }, null, NOW), []);
  assert.deepEqual(filterEvents([], {}, null, NOW), []);
  assert.deepEqual(ids(filterEvents(rows, {}, null, NaN)), [1,2,3,4,5,6]);
  assert.deepEqual(filterEvents(rows, { status: 'past' }, null, NaN), []);
  assert.deepEqual(filterEvents(rows, { status: 'upcoming' }, null, NaN), []);
});

test('[AC-40] Malformed filters fail readably; personal views require a signed-in actor', () => {
  for (const filters of [null, [], 'search', { q: null }, { q: 7 }, { q: [] }, { q: 'x'.repeat(121) }, { status: 'invented' }, { status: [] }, { view: [] }, { view: 'other' }]) {
    assert.throws(() => filterEvents(rows, filters, 7, NOW), { status: 400 });
  }
  for (const view of ['registered', 'organized']) assert.throws(() => filterEvents(rows, { view }, null, NOW), { status: 401 });
});

const dir = mkdtempSync(join(tmpdir(), 'discovery-service-'));
process.env.DB_PATH = join(dir, 'test.sqlite');
runMigrations();
const db = getDb();
after(() => { db.close(); rmSync(dir, { recursive: true, force: true }); });
const user = (name, email) => db.prepare('INSERT INTO users(name,email) VALUES(?,?)').run(name, email).lastInsertRowid;
const owner = user('Organizer', 'owner@example.com'), outsider = user('Other', 'outsider@example.com');
const event = (title, date = '2035-01-01T12:00:00Z') => db.prepare('INSERT INTO events(title,date,location,capacity,organizer_id) VALUES(?,?,?,?,?)').run(title, date, 'Campus', 100, owner).lastInsertRowid;
const registered = event('Discovery Registration');
db.prepare('INSERT INTO registrations(user_id,event_id) VALUES(?,?)').run(outsider, registered);

test('[AC-40] Personal discovery uses persisted registrations and real organizer ownership', () => {
  assert.deepEqual(ids(getEventsForUser(outsider, NOW, { view: 'registered' })), [registered]);
  assert.deepEqual(ids(getEventsForUser(owner, NOW, { view: 'organized', q: 'Discovery' })), [registered]);
  assert.equal(getEventsForUser(outsider, NOW, { view: 'registered' })[0].is_registered, true);
  assert.throws(() => getEventsForUser(null, NOW, { view: 'registered' }), { status: 401 });
  assert.throws(() => getEventsForUser(999999, NOW, { view: 'organized' }), { status: 401 });
  assert.throws(() => getEventsForUser(owner, NOW, null), { status: 400 });
});

test('[AC-41] Only the stored organizer may read paginated names/times; private credentials and emails never appear', () => {
  const id = event('Organizer roster');
  for (let i = 0; i < 53; i++) {
    const person = user(i === 0 ? null : i === 1 ? ' ' : i === 2 ? '<img src=x onerror=alert(1)>' : i === 3 ? 'name-as-email@example.com' : `Student ${i}`, `private-${i}@example.com`);
    db.prepare('INSERT INTO registrations(user_id,event_id,created_at) VALUES(?,?,?)').run(person, id, '2029-12-01 12:00:00');
  }
  const first = getEventAttendees(owner, id);
  assert.equal(first.total, 53); assert.equal(first.limit, 50); assert.equal(first.offset, 0); assert.equal(first.hasMore, true);
  assert.equal(first.attendees.length, 50);
  assert.deepEqual(Object.keys(first.attendees[0]).sort(), ['name', 'registeredAt']);
  assert.deepEqual(first.attendees.slice(0, 2).map(row => row.name), ['Student', 'Student']);
  assert.equal(first.attendees[3].name, 'Student');
  assert.equal(first.attendees[0].registeredAt, '2029-12-01T12:00:00.000Z');
  const next = getEventAttendees(owner, id, '50');
  assert.equal(next.attendees.length, 3); assert.equal(next.hasMore, false); assert.equal(next.attendees[0].name, 'Student 50');
  assert.equal(getEventAttendees(owner, id, 500).attendees.length, 0);
  assert.equal(getEventAttendees(owner, id, '0').offset, 0);
  assert.doesNotMatch(JSON.stringify(first), /@example|password|google_id|university_email|user_id/);
  assert.throws(() => getEventAttendees(outsider, id), { status: 403 });
  for (const actor of [null, 0, '7', 999999]) assert.throws(() => getEventAttendees(actor, id), { status: 401 });
  for (const badId of [0, -1, '1', NaN, 1.5]) assert.throws(() => getEventAttendees(owner, badId), { status: 400 });
  assert.throws(() => getEventAttendees(owner, 999999), { status: 404 });
  for (const offset of [null, -1, 0.1, NaN, Infinity, 1000001, '01', '-1', '1e2', '10000000', [], {}]) {
    assert.throws(() => getEventAttendees(owner, id, offset), { status: 400 });
  }
});

test('[AC-41] Rosters remain visible for past/cancelled events and reflect cancellation without changing other registrations', () => {
  const past = event('Past roster', '2000-01-01T12:00:00Z');
  assert.deepEqual(getEventAttendees(owner, past).attendees, []);
  db.prepare('UPDATE events SET cancelled_at=? WHERE id=?').run('cancelled', past);
  assert.equal(getEventAttendees(owner, past).total, 0);
  assert.equal(getEventAttendees(owner, registered).total, 1);
  cancelEventRegistration(outsider, registered, NOW);
  assert.equal(getEventAttendees(owner, registered).total, 0);
});
