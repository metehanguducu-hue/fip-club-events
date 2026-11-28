import { getDb } from './db.js';

export function saveSessionToken(hash, userId, sessionId, expiresAt, now) {
  const db = getDb();
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('DELETE FROM mcp_tokens WHERE expires_at <= ? OR revoked_at IS NOT NULL').run(now);
    db.prepare('UPDATE mcp_tokens SET revoked_at = ? WHERE session_id = ?').run(now, sessionId);
    db.prepare('INSERT INTO mcp_tokens (token_hash, user_id, session_id, expires_at) VALUES (?, ?, ?, ?)')
      .run(hash, userId, sessionId, expiresAt);
    db.exec('COMMIT');
  } catch (error) { db.exec('ROLLBACK'); throw error; }
}
export function findActiveToken(hash, now) {
  return getDb().prepare('SELECT user_id FROM mcp_tokens WHERE token_hash = ? AND revoked_at IS NULL AND expires_at > ?').get(hash, now);
}
export function revokeSessionTokens(sessionId, now) {
  getDb().prepare('UPDATE mcp_tokens SET revoked_at = ? WHERE session_id = ? AND revoked_at IS NULL').run(now, sessionId);
}
