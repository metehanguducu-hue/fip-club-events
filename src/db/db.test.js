import { getDb, runMigrations } from './db.js';
import assert from 'node:assert';
import fs from 'node:fs';
import test from 'node:test';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Use a temporary test db
const testDbPath = './test_database.sqlite';
if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);
process.env.DB_PATH = testDbPath;

// Run migrations
runMigrations();
const db = getDb();

// Test 1: Tables exist
const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('users', 'events', 'registrations')").all();
assert.strictEqual(tables.length, 3, 'All 3 tables should exist');

// Test 2: Insert user and event
db.prepare("INSERT INTO users (email, name) VALUES (?, ?)").run('dbtest_student1@uni.bg', 'Student Test');
const user = db.prepare("SELECT * FROM users WHERE email = ?").get('dbtest_student1@uni.bg');
assert.ok(user.id, 'User inserted');

db.prepare("INSERT INTO events (title, date, capacity, organizer_id) VALUES (?, ?, ?, ?)").run('Coding Workshop', '2026-11-01', 1, user.id);
const event = db.prepare("SELECT * FROM events WHERE title = ?").get('Coding Workshop');
assert.ok(event.id, 'Event inserted');

// Test 3: Insert registration (AC-1)
db.prepare("INSERT INTO registrations (user_id, event_id) VALUES (?, ?)").run(user.id, event.id);
const reg = db.prepare("SELECT * FROM registrations WHERE user_id = ? AND event_id = ?").get(user.id, event.id);
assert.ok(reg.id, 'Registration inserted');

// Test 4: Duplicate registration throws error (AC-9)
let duplicateThrown = false;
try {
  db.prepare("INSERT INTO registrations (user_id, event_id) VALUES (?, ?)").run(user.id, event.id);
} catch (err) {
  duplicateThrown = true;
  assert.ok(err.message.includes('UNIQUE constraint failed'), 'Should throw unique constraint error on duplicate registration');
}
assert.ok(duplicateThrown, 'Duplicate registration must be prevented by database UNIQUE constraint');

// Cleanup
db.close();
if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);

console.log('Step 1 DB verification passed successfully!');


test('[AC-26] Numbered migrations preserve legacy rows and run only once', () => {
  const directory = fs.mkdtempSync(join(tmpdir(), 'club-migrate-'));
  process.env.DB_PATH = join(directory, 'legacy.sqlite');
  const legacy = getDb();
  try {
    // Simulate the deployed pre-migration-runner database using unchanged 001.
    legacy.exec(fs.readFileSync(new URL('./migrations/001-initial-migration.sql', import.meta.url), 'utf8'));
    legacy.prepare('INSERT INTO users (id, email, password_hash, name) VALUES (?, ?, ?, ?)').run(50, 'legacy@uni.bg', 'preserved-hash', 'Legacy');
    legacy.prepare('INSERT INTO events (id, title, date, capacity, organizer_id) VALUES (?, ?, ?, ?, ?)').run(75, 'Existing event', '2030-12-10T10:00:00Z', 20, 50);
    legacy.prepare('INSERT INTO registrations (id, user_id, event_id) VALUES (?, ?, ?)').run(100, 50, 75);
    runMigrations();
    assert.strictEqual(legacy.prepare('SELECT count(*) AS n FROM university_verifications').get().n, 0, 'Migration must not silently verify legacy users');
    assert.strictEqual(legacy.prepare('SELECT password_hash FROM users WHERE id = 50').get().password_hash, 'preserved-hash');
    assert.strictEqual(legacy.prepare('SELECT organizer_id, cancelled_at FROM events WHERE id = 75').get().organizer_id, 50);
    assert.strictEqual(legacy.prepare('SELECT cancelled_at FROM events WHERE id = 75').get().cancelled_at, null);
    assert.strictEqual(legacy.prepare('SELECT user_id FROM registrations WHERE id = 100').get().user_id, 50);
    legacy.prepare('UPDATE events SET cancelled_at = ? WHERE id = 75').run('2029-01-01T00:00:00Z');
    runMigrations();
    assert.strictEqual(legacy.prepare('SELECT count(*) AS n FROM schema_migrations').get().n, 4);
    assert.strictEqual(legacy.prepare('SELECT cancelled_at FROM events WHERE id = 75').get().cancelled_at, '2029-01-01T00:00:00Z');
    assert.strictEqual(legacy.prepare('SELECT count(*) AS n FROM registrations WHERE event_id = 75').get().n, 1);
  } finally {
    legacy.close(); fs.rmSync(directory, { recursive: true, force: true });
  }
});
