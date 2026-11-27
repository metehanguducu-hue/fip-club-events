import { getDb } from './db.js';

// Match older mixed-case addresses without changing existing rows or user IDs.
export function findUsersByEmail(email) {
  return getDb().prepare(
    'SELECT id, email, password_hash, name FROM users WHERE lower(trim(email)) = ? LIMIT 2'
  ).all(email);
}

export function findSafeUserById(id) {
  return getDb().prepare('SELECT id, email, name FROM users WHERE id = ?').get(id);
}

export function insertUserIfEmailUnused(email, passwordHash, name) {
  // The single statement also prevents a duplicate after async password hashing.
  const result = getDb().prepare(`
    INSERT INTO users (email, password_hash, name)
    SELECT ?, ?, ?
    WHERE NOT EXISTS (SELECT 1 FROM users WHERE lower(trim(email)) = ?)
  `).run(email, passwordHash, name, email);
  return result.changes ? findSafeUserById(result.lastInsertRowid) : null;
}
