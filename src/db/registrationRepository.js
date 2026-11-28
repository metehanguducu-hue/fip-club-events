import { getDb } from './db.js';

export function getRegisteredEventIds(userId) {
  return getDb().prepare('SELECT event_id FROM registrations WHERE user_id = ?')
    .all(userId).map((row) => row.event_id);
}

export function deleteRegistration(userId, eventId) {
  return getDb().prepare('DELETE FROM registrations WHERE user_id = ? AND event_id = ?')
    .run(userId, eventId).changes;
}

export function listEventAttendees(eventId, limit, offset) {
  return getDb().prepare(`
    SELECT u.name,
      strftime('%Y-%m-%dT%H:%M:%fZ', r.created_at) AS registeredAt
    FROM registrations r JOIN users u ON u.id = r.user_id
    WHERE r.event_id = ? ORDER BY r.id ASC LIMIT ? OFFSET ?
  `).all(eventId, limit, offset);
}

export function getPastRegisteredEvents(userId, beforeDate, limit) {
  return getDb().prepare(`
    SELECT e.id, e.title, e.description, e.date, e.cancelled_at
    FROM registrations r JOIN events e ON e.id = r.event_id
    WHERE r.user_id = ? AND e.cancelled_at IS NULL
      AND julianday(e.date) < julianday(?)
    ORDER BY julianday(e.date) DESC, e.id DESC LIMIT ?
  `).all(userId, beforeDate, limit);
}
