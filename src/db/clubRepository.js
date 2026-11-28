import { getDb } from './db.js';

const clubColumns = `SELECT c.*,
  (SELECT COUNT(*) FROM club_memberships m WHERE m.club_id = c.id) AS member_count,
  EXISTS(SELECT 1 FROM club_memberships m WHERE m.club_id = c.id AND m.user_id = ?) AS is_member
  FROM clubs c`;

export function listClubs(userId) {
  return getDb().prepare(`${clubColumns} ORDER BY c.name COLLATE NOCASE, c.id`).all(userId);
}
export function findClub(clubId, userId) {
  return getDb().prepare(`${clubColumns} WHERE c.id = ?`).get(userId, clubId);
}
export function insertClub(userId, name, nameKey, description) {
  return getDb().prepare('INSERT INTO clubs(name,name_key,description,organizer_id) VALUES(?,?,?,?)')
    .run(name, nameKey, description, userId).lastInsertRowid;
}
export function addClubMember(clubId, userId) {
  return getDb().prepare('INSERT OR IGNORE INTO club_memberships(club_id,user_id) VALUES(?,?)').run(clubId, userId).changes;
}
export function removeClubMember(clubId, userId) {
  return getDb().prepare('DELETE FROM club_memberships WHERE club_id=? AND user_id=?').run(clubId, userId).changes;
}
export function insertClubAnnouncement(clubId, eventId, userId, message) {
  return getDb().prepare('INSERT INTO club_announcements(club_id,event_id,author_id,message) VALUES(?,?,?,?)')
    .run(clubId, eventId, userId, message).lastInsertRowid;
}
export function listClubAnnouncements(clubId, limit, offset) {
  const db = getDb();
  const total = db.prepare('SELECT COUNT(*) AS n FROM club_announcements WHERE club_id=?').get(clubId).n;
  const announcements = db.prepare(`SELECT a.id,a.message,
    strftime('%Y-%m-%dT%H:%M:%fZ', a.created_at) AS publishedAt,
    e.id AS eventId,e.title AS eventTitle,e.date AS eventDate,e.location AS eventLocation,
    e.cancelled_at AS eventCancelledAt,e.club_id AS currentClubId
    FROM club_announcements a JOIN events e ON e.id=a.event_id
    WHERE a.club_id=? ORDER BY a.id DESC LIMIT ? OFFSET ?`).all(clubId, limit, offset);
  return { total, announcements };
}
