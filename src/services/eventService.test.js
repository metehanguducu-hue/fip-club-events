import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getDb, runMigrations } from '../db/db.js';
import { registerUserForEvent, getEventById, getEventsForUser, createEvent } from './eventService.js';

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

  const e1 = db.prepare("INSERT INTO events (title, date, capacity, organizer_id) VALUES (?, ?, ?, ?)").run('Small Workshop', '2026-11-01', 1, user1Id);
  const e2 = db.prepare("INSERT INTO events (title, date, capacity, organizer_id) VALUES (?, ?, ?, ?)").run('Strict Capacity Workshop', '2026-11-02', 1, user1Id);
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
    const eventId = db.prepare('INSERT INTO events (title, date, capacity) VALUES (?, ?, ?)')
      .run('Status Service', '2027-01-03', 2).lastInsertRowid;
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
