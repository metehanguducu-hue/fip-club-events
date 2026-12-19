import { verifiedUniversityFixture } from '../test/university-fixture.js';
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getDb, runMigrations } from '../db/db.js';
import { registerUserForEvent, getEventById, getEventsForUser, createEvent, updateEvent, cancelEvent } from './eventService.js';

test('Event Service: [AC-1], [AC-2], [AC-9] and error handling', () => {
  const testDbPath = './test_service_database.sqlite';
  process.env.DB_PATH = testDbPath;
  if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);

  runMigrations();
  const db = getDb();

  // Seed test users and events
  const u1 = db.prepare("INSERT INTO users (email, name) VALUES (?, ?)").run('srvtest1@uni.bg', 'Student One');
  const u2 = db.prepare("INSERT INTO users (email, name) VALUES (?, ?)").run('srvtest2@uni.bg', 'Student Two');
  const user1Id = u1.lastInsertRowid;
  const user2Id = u2.lastInsertRowid;
  verifiedUniversityFixture(db, user1Id); verifiedUniversityFixture(db, user2Id);

  const e1 = db.prepare("INSERT INTO events (title, date, capacity, organizer_id) VALUES (?, ?, ?, ?)").run('Small Workshop', new Date(Date.now() + 7 * 86400000).toISOString(), 1, user1Id);
  const e2 = db.prepare("INSERT INTO events (title, date, capacity, organizer_id) VALUES (?, ?, ?, ?)").run('Strict Capacity Workshop', new Date(Date.now() + 8 * 86400000).toISOString(), 1, user1Id);
  const event1Id = e1.lastInsertRowid;
  const event2Id = e2.lastInsertRowid;

  // Test non-existent event (404)
  assert.throws(() => {
    registerUserForEvent(user1Id, 99999);
  }, (err) => {
    return err.status === 404 && err.message === 'Event not found';
  }, 'Should throw 404 when event does not exist');

  // Test non-existent user (404)
  assert.throws(() => {
    registerUserForEvent(99999, event1Id);
  }, (err) => {
    return err.status === 404 && err.message === 'User not found';
  }, 'Should throw 404 when user does not exist');

  // Test AC-1: Successful registration
  const result1 = registerUserForEvent(user1Id, event1Id);
  assert.strictEqual(result1.success, true, '[AC-1] Should successfully register student 1 for event 1');
  const event1 = getEventById(event1Id);
  assert.strictEqual(event1.registration_count, 1, '[AC-1] Registration count should be 1');

  // Test AC-9: Duplicate registration prevention
  let duplicateError = null;
  try {
    registerUserForEvent(user1Id, event1Id);
  } catch (err) {
    duplicateError = err;
  }
  assert.ok(duplicateError, '[AC-9] Should throw error on duplicate registration');
  assert.strictEqual(duplicateError.status, 409, '[AC-9] Duplicate registration should return status 409');
  const event1AfterDup = getEventById(event1Id);
  assert.strictEqual(event1AfterDup.registration_count, 1, '[AC-9] Registration count should remain 1');

  // Test AC-2: Full event capacity control
  const result2 = registerUserForEvent(user2Id, event2Id);
  assert.strictEqual(result2.success, true, 'Student 2 should register for event 2 successfully');

  let fullError = null;
  try {
    registerUserForEvent(user1Id, event2Id);
  } catch (err) {
    fullError = err;
  }
  assert.ok(fullError, '[AC-2] Should throw error when event is full');
  assert.strictEqual(fullError.status, 409, '[AC-2] Full event error should have status 409');
  assert.strictEqual(fullError.message, 'This event is full', '[AC-2] Error message should be "This event is full"');

  // Cleanup
  db.close();
  if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);
});


test('[AC-19] Registration flags are boolean, user-specific and do not change event counts', () => {
  const directory = fs.mkdtempSync(join(tmpdir(), 'club-event-status-'));
  process.env.DB_PATH = join(directory, 'test.sqlite');
  runMigrations();
  const db = getDb();
  try {
    const user = db.prepare('INSERT INTO users (email) VALUES (?)').run('status-service@example.com').lastInsertRowid;
    verifiedUniversityFixture(db, user);
    const eventId = db.prepare('INSERT INTO events (title, date, capacity) VALUES (?, ?, ?)')
      .run('Status Service', new Date(Date.now() + 7 * 86400000).toISOString(), 2).lastInsertRowid;
    registerUserForEvent(user, eventId);
    const owned = getEventsForUser(user);
    assert.strictEqual(owned.find(event => event.id === eventId).is_registered, true);
    assert.strictEqual(owned.find(event => event.id === eventId).registration_count, 1);
    assert.strictEqual(owned.filter(event => event.is_registered).length, 1);
    for (const list of [getEventsForUser(), getEventsForUser(null), getEventsForUser(999999)]) {
      assert.ok(list.every(event => event.is_registered === false));
      assert.strictEqual(list.find(event => event.id === eventId).registration_count, 1);
    }
  } finally {
    db.close();
    fs.rmSync(directory, { recursive: true, force: true });
  }
});


function withCreationDb(run) {
  const directory = fs.mkdtempSync(join(tmpdir(), 'club-event-create-'));
  process.env.DB_PATH = join(directory, 'test.sqlite');
  runMigrations();
  const db = getDb();
  try {
    const userId = db.prepare('INSERT INTO users (email) VALUES (?)').run('create-service@example.com').lastInsertRowid;
    verifiedUniversityFixture(db, userId);
    return run(db, userId);
  } finally {
    db.close(); fs.rmSync(directory, { recursive: true, force: true });
  }
}
const validEvent = () => ({ title: '  Coding Workshop  ', description: '  Learn together  ', date: '2030-12-10T10:30:00.000Z', location: ' Lab 301 ', capacity: 20 });
const testNow = Date.parse('2029-01-01T00:00:00Z');

test('[AC-3] Create an event, trim text, preserve timezone, and assign the actual organizer', () => withCreationDb((db, userId) => {
  const result = createEvent(userId, { ...validEvent(), organizer_id: 999999 }, testNow);
  assert.strictEqual(result.organizer_id, userId);
  assert.strictEqual(result.title, 'Coding Workshop');
  assert.strictEqual(result.description, 'Learn together');
  assert.strictEqual(result.location, 'Lab 301');
  assert.strictEqual(result.capacity, 20);
  assert.strictEqual(result.registration_count, 0);
  assert.strictEqual(result.date, '2030-12-10T10:30:00.000Z');
  assert.ok(getEventsForUser(userId).some(event => event.id === result.id));
  const other = createEvent(userId, { ...validEvent(), description: undefined, date: '2030-12-11T12:30:00+02:00' }, testNow);
  assert.strictEqual(other.description, '');
  assert.strictEqual(other.date, '2030-12-11T10:30:00.000Z');
}));

test('[AC-20] Invalid creation fields are rejected before inserting any event', () => withCreationDb((db, userId) => {
  const patches = [
    { title: '' }, { title: 'ab' }, { title: {} }, { title: 'x'.repeat(121) },
    { description: null }, { description: [] }, { description: 'x'.repeat(2001) },
    { location: '' }, { location: 12 }, { location: 'x'.repeat(161) },
    { capacity: 0 }, { capacity: -1 }, { capacity: 1.5 }, { capacity: '3' }, { capacity: null }, { capacity: 100001 },
    { date: null }, { date: {} }, { date: 'invalid' }, { date: '2030-01-01T10:00' },
    { date: '2028-01-01T10:00:00Z' }, { date: '2029-01-01T00:00:00Z' },
    { date: '2030-02-30T10:00:00Z' }, { date: '2030-13-01T10:00:00Z' },
    { date: '2030-01-01T24:00:00Z' }, { date: '2030-01-01T10:61:00Z' }, { date: '2030-01-01T10:00:61Z' }
  ];
  const before = db.prepare('SELECT count(*) AS n FROM events').get().n;
  for (const patch of patches) {
    assert.throws(() => createEvent(userId, { ...validEvent(), ...patch }, testNow), error => error.status === 400, JSON.stringify(patch));
  }
  for (const body of [null, undefined, 'text', []]) {
    assert.throws(() => createEvent(userId, body, testNow), error => error.status === 400);
  }
  assert.strictEqual(db.prepare('SELECT count(*) AS n FROM events').get().n, before);
}));

test('[AC-3] [AC-21] Event creation rejects missing, invalid and unknown organizer identities', () => withCreationDb((db, userId) => {
  const before = db.prepare('SELECT count(*) AS n FROM events').get().n;
  for (const actor of [null, undefined, '1', 0, -1, 1.5, 999999]) {
    assert.throws(() => createEvent(actor, validEvent(), testNow), error => error.status === 401);
  }
  assert.strictEqual(db.prepare('SELECT count(*) AS n FROM events').get().n, before);
}));


test('[AC-22] Owner updates fields while preserving event identity, ownership and registrations', () => withCreationDb((db, userId) => {
  const event = createEvent(userId, validEvent(), testNow);
  registerUserForEvent(userId, event.id);
  const updated = updateEvent(userId, event.id, { title: 'Updated title', location: 'Lab 500', capacity: 30, organizer_id: 999999 }, testNow);
  assert.strictEqual(updated.id, event.id);
  assert.strictEqual(updated.organizer_id, userId);
  assert.strictEqual(updated.registration_count, 1);
  assert.strictEqual(updated.title, 'Updated title');
  assert.strictEqual(updated.location, 'Lab 500');
  assert.strictEqual(updated.capacity, 30);
  assert.strictEqual(updated.date, event.date);
  const timeChange = updateEvent(userId, event.id, { date: '2030-12-11T15:00:00+02:00', description: '' }, testNow);
  assert.strictEqual(timeChange.date, '2030-12-11T13:00:00.000Z');
  assert.strictEqual(timeChange.description, '');
}));

test('[AC-23] Service ownership checks reject another real user and invalid actors', () => withCreationDb((db, userId) => {
  const other = db.prepare('INSERT INTO users (email) VALUES (?)').run('other-organizer@example.com').lastInsertRowid;
    verifiedUniversityFixture(db, other);
  const event = createEvent(userId, validEvent(), testNow);
  assert.throws(() => updateEvent(other, event.id, { organizer_id: other, title: 'Stolen' }, testNow), error => error.status === 403);
  assert.throws(() => cancelEvent(other, event.id, testNow), error => error.status === 403);
  for (const actor of [null, 0, '1', 999999]) {
    assert.throws(() => updateEvent(actor, event.id, { title: 'Changed' }, testNow), error => error.status === 401);
    assert.throws(() => cancelEvent(actor, event.id, testNow), error => error.status === 401);
  }
  for (const id of [-1, 0, '1']) assert.throws(() => cancelEvent(userId, id, testNow), error => error.status === 400);
  assert.throws(() => updateEvent(userId, 999999, { title: 'Missing' }, testNow), error => error.status === 404);
  assert.throws(() => cancelEvent(userId, 999999, testNow), error => error.status === 404);
  assert.strictEqual(getEventById(event.id).title, event.title);
  assert.strictEqual(getEventById(event.id).cancelled_at, null);
}));

test('[AC-24] Capacity cannot drop below attendance and invalid edits do not change the row', () => withCreationDb((db, userId) => {
  const other = db.prepare('INSERT INTO users (email) VALUES (?)').run('capacity-other@example.com').lastInsertRowid;
    verifiedUniversityFixture(db, other);
  const event = createEvent(userId, validEvent(), testNow);
  registerUserForEvent(userId, event.id); registerUserForEvent(other, event.id);
  assert.throws(() => updateEvent(userId, event.id, { capacity: 1 }, testNow), error => error.status === 409);
  for (const input of [{}, null, [], 'bad', { organizer_id: other }, { capacity: 0 }, { title: '' }, { date: '2020-01-01T10:00:00Z' }]) {
    assert.throws(() => updateEvent(userId, event.id, input, testNow), error => error.status === 400);
  }
  assert.strictEqual(getEventById(event.id).capacity, 20);
  assert.strictEqual(updateEvent(userId, event.id, { capacity: 2 }, testNow).registration_count, 2);
}));

test('[AC-25] Cancellation preserves attendees, is idempotent and closes registration/editing', () => withCreationDb((db, userId) => {
  const other = db.prepare('INSERT INTO users (email) VALUES (?)').run('cancel-other@example.com').lastInsertRowid;
    verifiedUniversityFixture(db, other);
  const event = createEvent(userId, validEvent(), testNow);
  registerUserForEvent(userId, event.id);
  const cancelled = cancelEvent(userId, event.id, testNow);
  assert.strictEqual(cancelled.cancelled_at, new Date(testNow).toISOString());
  assert.strictEqual(cancelled.registration_count, 1);
  assert.strictEqual(getEventsForUser(userId).find(row => row.id === event.id).is_registered, true);
  assert.strictEqual(cancelEvent(userId, event.id, testNow + 1000).cancelled_at, cancelled.cancelled_at);
  assert.throws(() => registerUserForEvent(other, event.id), error => error.status === 409 && error.message === 'This event is cancelled');
  assert.throws(() => updateEvent(userId, event.id, { title: 'Cannot change' }, testNow), error => error.status === 409);
  assert.strictEqual(db.prepare('SELECT count(*) AS n FROM registrations WHERE event_id = ?').get(event.id).n, 1);
}));

test('[AC-22] [AC-25] Started events cannot be edited or cancelled', () => withCreationDb((db, userId) => {
  const event = createEvent(userId, validEvent(), testNow);
  const later = Date.parse(event.date) + 1;
  assert.throws(() => updateEvent(userId, event.id, { title: 'Too late' }, later), error => error.status === 409);
  assert.throws(() => cancelEvent(userId, event.id, later), error => error.status === 409);
  assert.strictEqual(getEventById(event.id).cancelled_at, null);
}));


test('[AC-36] Registration closes at the exact start; past/invalid dates and bad clocks cannot insert rows', () => withCreationDb((db, userId) => {
  const now = Date.parse('2030-01-01T12:00:00Z');
  const snapshot = () => db.prepare('SELECT * FROM registrations ORDER BY id').all();
  for (const date of [new Date(now - 1).toISOString(), new Date(now).toISOString(), 'invalid', '']) {
    const id = db.prepare('INSERT INTO events(title,date,capacity,organizer_id) VALUES(?,?,?,?)')
      .run('Closed registration', date, 5, userId).lastInsertRowid;
    const before = snapshot();
    assert.throws(() => registerUserForEvent(userId, id, now), error => error.status === 409 && error.message.includes('Registration is closed'));
    assert.deepStrictEqual(snapshot(), before);
  }
  const id = db.prepare('INSERT INTO events(title,date,capacity,organizer_id) VALUES(?,?,?,?)')
    .run('Last millisecond', new Date(now + 1).toISOString(), 5, userId).lastInsertRowid;
  for (const clock of [NaN, Infinity, -Infinity, -1]) {
    assert.throws(() => registerUserForEvent(userId, id, clock), error => error.status === 409);
    assert.strictEqual(getEventById(id).registration_count, 0);
  }
  assert.strictEqual(registerUserForEvent(userId, id, now).success, true);
  assert.strictEqual(getEventById(id).registration_count, 1);
}));

test('[AC-36] Registration uses absolute timezone timestamps and preserves existing attendance after start', () => withCreationDb((db, userId) => {
  const now = Date.parse('2030-01-01T12:00:00Z');
  const other = db.prepare('INSERT INTO users(email) VALUES(?)').run('start-boundary@example.com').lastInsertRowid;
    verifiedUniversityFixture(db, other);
  const id = db.prepare('INSERT INTO events(title,date,capacity,organizer_id) VALUES(?,?,?,?)')
    .run('Offset boundary', '2030-01-01T14:00:00+02:00', 5, userId).lastInsertRowid;
  registerUserForEvent(userId, id, now - 1);
  const existing = db.prepare('SELECT * FROM registrations WHERE event_id=?').all(id);
  assert.throws(() => registerUserForEvent(other, id, now), error => error.status === 409);
  assert.deepStrictEqual(db.prepare('SELECT * FROM registrations WHERE event_id=?').all(id), existing);
  assert.strictEqual(getEventsForUser(userId, now).find(row => row.id === id).is_registered, true);
}));

test('[AC-40] R22 - Greek sigma variants should match in event search', async () => {
  const { filterEvents } = await import('./eventDiscoveryService.js');

  const events = [{
    id: 1,
    title: 'ΚΟΣΜΟΣ',
    description: '',
    location: 'Sofia',
    date: '2030-01-01T12:00:00Z',
    capacity: 10,
    registration_count: 0
  }];

  const result = filterEvents(
    events,
    { q: 'κοσμοσ' },
    null,
    Date.now()
  );

  assert.strictEqual(
    result.length,
    1,
    'Greek sigma variants should match during case-insensitive search'
  );
});
