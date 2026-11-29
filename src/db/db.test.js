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
    assert.strictEqual(legacy.prepare('SELECT count(*) AS n FROM schema_migrations').get().n, 6);
    assert.strictEqual(legacy.prepare('SELECT club_id FROM events WHERE id=75').get().club_id, null, 'Existing events must not be silently assigned to a club');
    assert.strictEqual(legacy.prepare('SELECT count(*) AS n FROM clubs').get().n, 0, 'No real club or membership is fabricated during upgrade');
    assert.strictEqual(legacy.prepare('SELECT cancelled_at FROM events WHERE id = 75').get().cancelled_at, '2029-01-01T00:00:00Z');
    assert.strictEqual(legacy.prepare('SELECT count(*) AS n FROM registrations WHERE event_id = 75').get().n, 1);
  } finally {
    legacy.close(); fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('[AC-45] Club migration upgrades the exact pre-club schema once and preserves users, university proof, events and registrations',()=>{
 const dir=fs.mkdtempSync(join(tmpdir(),'pre-club-upgrade-'));process.env.DB_PATH=join(dir,'legacy.sqlite');const legacy=getDb();
 try{
  legacy.exec('CREATE TABLE schema_migrations(version TEXT PRIMARY KEY,applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)');
  const folder=new URL('./migrations/',import.meta.url);
  const versions=fs.readdirSync(folder).filter(name=>/^00[1-4]-.*\.sql$/.test(name)).sort();assert.equal(versions.length,4);
  for(const version of versions){legacy.exec(fs.readFileSync(new URL(version,folder),'utf8'));legacy.prepare('INSERT INTO schema_migrations(version) VALUES(?)').run(version);}
  legacy.prepare('INSERT INTO users(id,email,password_hash,name) VALUES(?,?,?,?)').run(70,'private-legacy@example.com','preserved-password-hash','Legacy student');
  legacy.prepare('INSERT INTO university_verifications(user_id,email,verified_at) VALUES(?,?,?)').run(70,'legacy@tu-sofia.bg',1);
  legacy.prepare('INSERT INTO events(id,title,date,capacity,organizer_id,cancelled_at) VALUES(?,?,?,?,?,?)').run(80,'Legacy event','2035-01-01T00:00:00Z',10,70,'preserved-cancellation');
  legacy.prepare('INSERT INTO registrations(id,user_id,event_id) VALUES(?,?,?)').run(90,70,80);
  const before={user:legacy.prepare('SELECT * FROM users WHERE id=70').get(),proof:legacy.prepare('SELECT * FROM university_verifications WHERE user_id=70').get(),event:legacy.prepare('SELECT * FROM events WHERE id=80').get(),registration:legacy.prepare('SELECT * FROM registrations WHERE id=90').get()};
  runMigrations();runMigrations();
  assert.deepEqual(legacy.prepare('SELECT * FROM users WHERE id=70').get(),before.user);assert.deepEqual(legacy.prepare('SELECT * FROM university_verifications WHERE user_id=70').get(),before.proof);
  const after=legacy.prepare('SELECT * FROM events WHERE id=80').get();assert.equal(after.club_id,null);delete after.club_id;assert.deepEqual(after,before.event);
  assert.deepEqual(legacy.prepare('SELECT * FROM registrations WHERE id=90').get(),before.registration);assert.equal(legacy.prepare('SELECT COUNT(*) AS n FROM schema_migrations').get().n,6);
  for(const table of ['clubs','club_memberships','club_announcements'])assert.equal(legacy.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n,0);
  assert.deepEqual(legacy.prepare('PRAGMA foreign_key_check').all(),[]);
 }finally{legacy.close();fs.rmSync(dir,{recursive:true,force:true});}
});

test('[AC-48] Attendance migration preserves exact pre-attendance rows, creates no assumed check-ins, runs once and persists explicit marks across connections',()=>{
 const previousEnv=process.env.NODE_ENV;process.env.NODE_ENV='production';
 const dir=fs.mkdtempSync(join(tmpdir(),'pre-attendance-upgrade-'));process.env.DB_PATH=join(dir,'legacy.sqlite');const legacy=getDb();
 try{
  legacy.exec('CREATE TABLE schema_migrations(version TEXT PRIMARY KEY,applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)');
  const folder=new URL('./migrations/',import.meta.url);
  const versions=fs.readdirSync(folder).filter(name=>/^00[1-5]-.*\.sql$/.test(name)).sort();assert.equal(versions.length,5);
  for(const version of versions){legacy.exec(fs.readFileSync(new URL(version,folder),'utf8'));legacy.prepare('INSERT INTO schema_migrations(version) VALUES(?)').run(version);}
  legacy.prepare('INSERT INTO users(id,email,password_hash,name) VALUES(?,?,?,?)').run(70,'legacy@example.com','preserved-password-hash','Legacy');
  legacy.prepare('INSERT INTO university_verifications(user_id,email,verified_at) VALUES(?,?,?)').run(70,'legacy@tu-sofia.bg',1);
  legacy.prepare('INSERT INTO clubs(id,name,name_key,description,organizer_id) VALUES(?,?,?,?,?)').run(71,'Existing club','existing club','Existing description',70);
  legacy.prepare('INSERT INTO club_memberships(club_id,user_id) VALUES(?,?)').run(71,70);
  legacy.prepare('INSERT INTO events(id,title,date,capacity,organizer_id,club_id,cancelled_at) VALUES(?,?,?,?,?,?,?)').run(80,'Existing event','2000-01-01T00:00:00Z',10,70,71,'preserved-cancelled');
  legacy.prepare('INSERT INTO registrations(id,user_id,event_id) VALUES(?,?,?)').run(90,70,80);
  legacy.prepare('INSERT INTO club_announcements(club_id,event_id,author_id,message) VALUES(?,?,?,?)').run(71,80,70,'Existing announcement');
  const tables=['users','university_verifications','clubs','club_memberships','events','registrations','club_announcements'];
  const before=tables.map(table=>legacy.prepare(`SELECT * FROM ${table}`).all());
  runMigrations();runMigrations();
  for(let i=0;i<tables.length;i++)assert.deepEqual(legacy.prepare(`SELECT * FROM ${tables[i]}`).all(),before[i],tables[i]);
  assert.equal(legacy.prepare('SELECT COUNT(*) AS n FROM schema_migrations').get().n,6);assert.equal(legacy.prepare('SELECT COUNT(*) AS n FROM event_attendance').get().n,0);
  assert.throws(()=>legacy.prepare('INSERT INTO event_attendance VALUES(?,?,?)').run(999,70,'2030-01-01T00:00:00Z'),/FOREIGN KEY/);
  legacy.prepare('INSERT INTO event_attendance VALUES(?,?,?)').run(90,70,'2030-01-01T00:00:00Z');
  const {DatabaseSync}=process.getBuiltinModule('node:sqlite');const reopened=new DatabaseSync(process.env.DB_PATH,{readOnly:true});
  try{assert.equal(reopened.prepare('SELECT checked_in_at FROM event_attendance WHERE registration_id=90').get().checked_in_at,'2030-01-01T00:00:00Z');}finally{reopened.close();}
  runMigrations();assert.equal(legacy.prepare('SELECT COUNT(*) AS n FROM event_attendance').get().n,1);assert.deepEqual(legacy.prepare('PRAGMA foreign_key_check').all(),[]);
 }finally{legacy.close();fs.rmSync(dir,{recursive:true,force:true});if(previousEnv===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=previousEnv;}
});
