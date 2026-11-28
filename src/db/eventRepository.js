import { getDb } from './db.js';

export function withEventTransaction(action) {
  const db = getDb();
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = action();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function listEvents() {
  return getDb().prepare(`SELECT e.*,
    (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id) AS registration_count
    FROM events e ORDER BY datetime(e.date) ASC, e.id ASC`).all();
}

export function findEvent(eventId) {
  return getDb().prepare(`SELECT e.*,
    (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id) AS registration_count
    FROM events e WHERE e.id = ?`).get(eventId);
}

export function insertEvent(organizerId, event) {
  return getDb().prepare(`
    INSERT INTO events (title, description, date, location, capacity, organizer_id, club_id)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(event.title, event.description, event.date, event.location, event.capacity, organizerId, event.clubId).lastInsertRowid;
}

export function saveEvent(eventId, event) {
  getDb().prepare(`UPDATE events SET title = ?, description = ?, date = ?, location = ?, capacity = ?, club_id = ?
    WHERE id = ?`).run(event.title, event.description, event.date, event.location, event.capacity, event.clubId, eventId);
  return findEvent(eventId);
}

export function markEventCancelled(eventId, timestamp) {
  getDb().prepare('UPDATE events SET cancelled_at = ? WHERE id = ?').run(timestamp, eventId);
  return findEvent(eventId);
}

export function hasRegistration(userId, eventId) {
  return Boolean(getDb().prepare('SELECT id FROM registrations WHERE user_id = ? AND event_id = ?').get(userId, eventId));
}

export function insertRegistration(userId, eventId) {
  return getDb().prepare('INSERT INTO registrations (user_id, event_id) VALUES (?, ?)').run(userId, eventId).lastInsertRowid;
}
