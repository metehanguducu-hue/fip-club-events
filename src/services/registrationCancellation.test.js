import { verifiedUniversityFixture } from '../test/university-fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getDb, runMigrations } from '../db/db.js';
import { cancelEventRegistration, getEventsForUser, getEventById, registerUserForEvent } from './eventService.js';

const NOW = Date.parse('2030-03-01T12:00:00Z');
const DAY = 24 * 60 * 60 * 1000;
function withDb(run) {
  const directory = mkdtempSync(join(tmpdir(), 'club-registration-cancel-'));
  process.env.DB_PATH = join(directory, 'test.sqlite');
  runMigrations();
  const db = getDb();
  const user = db.prepare('INSERT INTO users (email) VALUES (?)').run('cancel-student@example.com').lastInsertRowid;
  const other = db.prepare('INSERT INTO users (email) VALUES (?)').run('cancel-other@example.com').lastInsertRowid;
  const third = db.prepare('INSERT INTO users (email) VALUES (?)').run('cancel-third@example.com').lastInsertRowid;
  for (const id of [user, other, third]) verifiedUniversityFixture(db, id);
  const addEvent = (date = new Date(NOW + 2 * DAY).toISOString(), capacity = 2) =>
    db.prepare('INSERT INTO events (title, date, location, capacity, organizer_id) VALUES (?, ?, ?, ?, ?)')
      .run('Cancellation test workshop', date, 'Lab 302', capacity, other).lastInsertRowid;
  try { return run({ db, user, other, third, addEvent }); }
  finally { db.close(); rmSync(directory, { recursive: true, force: true }); }
}

test('[AC-6] Cancelling deletes only the caller registration and immediately frees a place in a full event', () => withDb(({ db, user, other, third, addEvent }) => {
  const id = addEvent();
  registerUserForEvent(user, id);
  registerUserForEvent(other, id);
  const oldOther = db.prepare('SELECT * FROM registrations WHERE user_id = ? AND event_id = ?').get(other, id);
  const before = getEventById(id);
  assert.equal(before.registration_count, 2);
  assert.deepEqual(cancelEventRegistration(user, id, NOW), { success: true, eventId: id });
  assert.equal(getEventsForUser(user, NOW).find(row => row.id === id).is_registered, false);
  assert.equal(getEventById(id).registration_count, 1);
  assert.equal(getEventById(id).title, before.title);
  assert.equal(getEventById(id).capacity, before.capacity);
  assert.equal(getEventById(id).organizer_id, other);
  assert.equal(getEventById(id).cancelled_at, null);
  assert.deepEqual(db.prepare('SELECT * FROM registrations WHERE user_id = ? AND event_id = ?').get(other, id), oldOther);
  assert.equal(registerUserForEvent(third, id).success, true);
  assert.equal(getEventById(id).registration_count, 2);
}));

test('[AC-6] A student can re-register after cancelling, without duplicate rows', () => withDb(({ db, user, addEvent }) => {
  const id = addEvent();
  registerUserForEvent(user, id);
  cancelEventRegistration(user, id, NOW);
  assert.equal(registerUserForEvent(user, id).success, true);
  assert.equal(db.prepare('SELECT count(*) AS n FROM registrations WHERE user_id = ? AND event_id = ?').get(user, id).n, 1);
}));

test('[AC-6] Exactly 24 hours is allowed; one millisecond after the cutoff is refused', () => withDb(({ db, user, addEvent }) => {
  for (const [timeRemaining, allowed] of [[DAY + 1, true], [DAY, true], [DAY - 1, false], [1, false], [0, false], [-1, false]]) {
    const id = addEvent(new Date(NOW + timeRemaining).toISOString());
    registerUserForEvent(user, id, NOW - 2 * DAY);
    if (allowed) assert.equal(cancelEventRegistration(user, id, NOW).success, true);
    else assert.throws(() => cancelEventRegistration(user, id, NOW), error => error.status === 409 && error.message.includes('24 hours'));
    assert.equal(db.prepare('SELECT count(*) AS n FROM registrations WHERE event_id = ?').get(id).n, allowed ? 0 : 1);
    const state = getEventsForUser(user, NOW).find(row => row.id === id);
    assert.equal(state.can_cancel_registration, false);
  }
}));

test('[AC-6] Timezone offsets use the same absolute 24-hour cutoff', () => withDb(({ user, addEvent }) => {
  const id = addEvent('2030-03-02T14:00:00+02:00');
  registerUserForEvent(user, id);
  const state = getEventsForUser(user, NOW).find(row => row.id === id);
  assert.equal(state.registration_cancellation_deadline, '2030-03-01T12:00:00.000Z');
  assert.equal(state.can_cancel_registration, true);
  assert.equal(cancelEventRegistration(user, id, NOW).success, true);
}));

test('[AC-6] [AC-31] Service rejects invalid/unknown actors and never cancels another student registration', () => withDb(({ db, user, other, addEvent }) => {
  const id = addEvent();
  registerUserForEvent(user, id);
  for (const actor of [null, undefined, 0, -1, '1', {}, 999999]) {
    assert.throws(() => cancelEventRegistration(actor, id, NOW), error => error.status === 401);
  }
  assert.throws(() => cancelEventRegistration(other, id, NOW), error => error.status === 404 && error.message.includes('not registered'));
  assert.deepEqual(db.prepare('SELECT user_id FROM registrations WHERE event_id = ?').all(id).map(row => row.user_id), [user]);
}));

test('[AC-6] Invalid or missing events and repeated cancellation preserve the database', () => withDb(({ user, addEvent }) => {
  const id = addEvent();
  registerUserForEvent(user, id);
  for (const invalid of [undefined, null, 0, -1, NaN, Infinity, 1.5, '1']) {
    assert.throws(() => cancelEventRegistration(user, invalid, NOW), error => error.status === 400);
  }
  assert.throws(() => cancelEventRegistration(user, 99999999, NOW), error => error.status === 404);
  cancelEventRegistration(user, id, NOW);
  assert.throws(() => cancelEventRegistration(user, id, NOW), error => error.status === 404);
  assert.equal(getEventById(id).registration_count, 0);
}));

test('[AC-6] Cancelled-event attendance remains preserved and malformed dates fail closed', () => withDb(({ db, user, addEvent }) => {
  const cancelled = addEvent();
  registerUserForEvent(user, cancelled);
  db.prepare('UPDATE events SET cancelled_at = ? WHERE id = ?').run(new Date(NOW).toISOString(), cancelled);
  assert.throws(() => cancelEventRegistration(user, cancelled, NOW), error => error.status === 409);
  assert.equal(getEventById(cancelled).registration_count, 1);
  const invalid = addEvent();
  registerUserForEvent(user, invalid, NOW);
  // Preserve malformed legacy attendance without creating an invalid new registration.
  db.prepare('UPDATE events SET date = ? WHERE id = ?').run('not-a-date', invalid);
  assert.throws(() => cancelEventRegistration(user, invalid, NOW), error => error.status === 409);
  assert.equal(getEventById(invalid).registration_count, 1);
  for (const id of [cancelled, invalid]) {
    const state = getEventsForUser(user, NOW).find(row => row.id === id);
    assert.equal(state.can_cancel_registration, false);
    assert.equal(state.registration_cancellation_deadline, null);
  }
}));

test('[AC-6] [AC-32] Eligibility and deadline are session-user specific and checked again at cancellation', () => withDb(({ db, user, other, addEvent }) => {
  const id = addEvent();
  registerUserForEvent(user, id);
  const own = getEventsForUser(user, NOW).find(row => row.id === id);
  assert.equal(own.can_cancel_registration, true);
  assert.equal(own.registration_cancellation_deadline, new Date(NOW + DAY).toISOString());
  for (const actor of [other, null, undefined]) {
    const row = getEventsForUser(actor, NOW).find(event => event.id === id);
    assert.equal(row.is_registered, false);
    assert.equal(row.can_cancel_registration, false);
    assert.equal(row.registration_cancellation_deadline, null);
  }
  db.prepare('UPDATE events SET date = ? WHERE id = ?').run(new Date(NOW + DAY - 1).toISOString(), id);
  assert.equal(getEventsForUser(user, NOW).find(row => row.id === id).can_cancel_registration, false);
  assert.throws(() => cancelEventRegistration(user, id, NOW), error => error.status === 409);
  assert.equal(getEventById(id).registration_count, 1);
}));

test('[AC-6] Invalid injected clock values cannot bypass the cutoff', () => withDb(({ user, addEvent }) => {
  const id = addEvent();
  registerUserForEvent(user, id);
  for (const now of [NaN, Infinity, -Infinity]) {
    assert.throws(() => cancelEventRegistration(user, id, now), error => error.status === 409);
    assert.equal(getEventsForUser(user, now).find(row => row.id === id).can_cancel_registration, false);
  }
}));
