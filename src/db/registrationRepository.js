import { getDb } from './db.js';

export function getRegisteredEventIds(userId) {
  return getDb().prepare('SELECT event_id FROM registrations WHERE user_id = ?')
    .all(userId).map((row) => row.event_id);
}

export function deleteRegistration(userId, eventId) {
  return getDb().prepare('DELETE FROM registrations WHERE user_id = ? AND event_id = ?')
    .run(userId, eventId).changes;
}
