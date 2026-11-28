import { getDb } from './db.js';

export function findUniversityVerification(userId) {
  return getDb().prepare('SELECT email, verified_at FROM university_verifications WHERE user_id = ?').get(userId);
}
export function reserveUniversityChallenge(row, limited) {
  const db = getDb();
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('DELETE FROM university_challenges WHERE created_at < ?').run(row.created_at - 86400000);
    const recent = db.prepare(`SELECT
      count(CASE WHEN user_id = ? THEN 1 END) AS user_count,
      count(CASE WHEN email = ? THEN 1 END) AS email_count,
      max(CASE WHEN user_id = ? THEN created_at END) AS last_request
      FROM university_challenges WHERE created_at > ?`).get(row.user_id, row.email, row.user_id, row.created_at - 3600000);
    if (limited(recent)) {
      db.exec('COMMIT');
      return false;
    }
    db.prepare('UPDATE university_challenges SET active = 0 WHERE user_id = ?').run(row.user_id);
    db.prepare(`INSERT INTO university_challenges(id,user_id,email,code_hash,created_at,expires_at)
      VALUES(?,?,?,?,?,?)`).run(row.id,row.user_id,row.email,row.code_hash,row.created_at,row.expires_at);
    db.exec('COMMIT');
    return true;
  } catch (error) { db.exec('ROLLBACK'); throw error; }
}
export function markUniversityDelivery(id, delivered) {
  getDb().prepare('UPDATE university_challenges SET delivered = ?, active = active * ? WHERE id = ?')
    .run(delivered ? 1 : 0, delivered ? 1 : 0, id);
}
export function checkUniversityChallenge(userId, now, matches) {
  const db = getDb();
  db.exec('BEGIN IMMEDIATE');
  try {
    const row = db.prepare('SELECT * FROM university_challenges WHERE user_id = ? AND active = 1').get(userId);
    let result = 'invalid';
    if (row && row.delivered && row.expires_at > now && row.attempts < 5) {
      db.prepare('UPDATE university_challenges SET attempts = attempts + 1 WHERE id = ?').run(row.id);
      if (matches(row)) {
        const claimed = db.prepare('SELECT user_id FROM university_verifications WHERE email = ?').get(row.email);
        if (!claimed) {
          db.prepare('INSERT INTO university_verifications(user_id,email,verified_at) VALUES(?,?,?)').run(userId,row.email,now);
          result = 'verified';
        } else { result = 'unavailable'; }
        db.prepare('UPDATE university_challenges SET active = 0 WHERE user_id = ?').run(userId);
      }
    }
    db.exec('COMMIT');
    return result;
  } catch (error) { db.exec('ROLLBACK'); throw error; }
}
