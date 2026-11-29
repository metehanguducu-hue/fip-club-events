import { getDb } from './db.js';

export function attendancePage(eventId, limit, offset) {
  return getDb().prepare(`SELECT r.id AS registrationId, u.name,
    strftime('%Y-%m-%dT%H:%M:%fZ', r.created_at) AS registeredAt,
    a.checked_in_at AS checkedInAt
    FROM registrations r JOIN users u ON u.id=r.user_id
    LEFT JOIN event_attendance a ON a.registration_id=r.id
    WHERE r.event_id=? ORDER BY r.id ASC LIMIT ? OFFSET ?`).all(eventId, limit, offset);
}

export function checkedInCount(eventId) {
  return getDb().prepare(`SELECT COUNT(*) AS count FROM event_attendance a
    JOIN registrations r ON r.id=a.registration_id WHERE r.event_id=?`).get(eventId).count;
}

export function eventRegistration(eventId, registrationId) {
  return getDb().prepare('SELECT id FROM registrations WHERE event_id=? AND id=?').get(eventId, registrationId);
}

export function saveAttendance(registrationId, actorId, timestamp) {
  getDb().prepare(`INSERT INTO event_attendance(registration_id,marked_by,checked_in_at)
    VALUES(?,?,?) ON CONFLICT(registration_id) DO NOTHING`).run(registrationId, actorId, timestamp);
}

export function clearAttendance(registrationId) {
  getDb().prepare('DELETE FROM event_attendance WHERE registration_id=?').run(registrationId);
}
