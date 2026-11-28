// Explicit precondition for older event/MCP tests. Never imported by production.
// Verification itself is tested through the real service and HTTP flow separately.
export function verifiedUniversityFixture(db, userId) {
  db.prepare(`INSERT OR IGNORE INTO university_verifications(user_id,email,verified_at)
    SELECT id, 'fixture-' || id || '@tu-sofia.bg', 1 FROM users WHERE id = ?`).run(userId);
}
