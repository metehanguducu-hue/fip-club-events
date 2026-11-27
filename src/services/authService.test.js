import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import bcrypt from 'bcrypt';
import { getDb, runMigrations } from '../db/db.js';
import * as auth from './authService.js';

const directory = mkdtempSync(join(tmpdir(), 'club-auth-service-'));
process.env.DB_PATH = join(directory, 'test.sqlite');
runMigrations();
const db = getDb();
after(() => { db.close(); rmSync(directory, { recursive: true, force: true }); });

const password = 'password123';
function profile(email, verified = true) { return { emails: [{ value: email, verified }], displayName: 'Google User' }; }
function assertSafe(user) { assert.deepEqual(Object.keys(user).sort(), ['email', 'id', 'name']); }

test('[AC-4] Registration stores a bcrypt hash and returns safe user fields', async () => {
  const user = await auth.registerUser('hash@example.com', password, 'Test User');
  const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(user.id);
  assert.notEqual(row.password_hash, password);
  assert.match(row.password_hash, /^\$2/);
  assert.equal(await bcrypt.compare(password, row.password_hash), true);
  assertSafe(user);
});

test('[AC-10] [AC-11] Login checks correct, incorrect and unknown credentials', async () => {
  const user = await auth.registerUser('login@example.com', password, 'Login User');
  const result = await auth.validateUser('login@example.com', password);
  assert.equal(result.id, user.id);
  assert.equal(result.name, 'Login User');
  assertSafe(result);
  assert.equal(await auth.validateUser('login@example.com', 'wrongpass'), null);
  assert.equal(await auth.validateUser('missing@example.com', password), null);
});

test('[AC-12] [AC-13] Email is trimmed and lowercased for registration and login', async () => {
  const user = await auth.registerUser('  MIXED@Example.com  ', password);
  assert.equal(user.email, 'mixed@example.com');
  assert.equal((await auth.validateUser(' MIXED@EXAMPLE.COM ', password)).id, user.id);
  await assert.rejects(() => auth.registerUser('Mixed@example.com', password), { status: 409, message: 'User already exists' });
});

test('[AC-13] Two concurrent normalized registrations create exactly one account', async () => {
  const results = await Promise.allSettled([
    auth.registerUser('race@example.com', password), auth.registerUser(' RACE@EXAMPLE.COM ', password)
  ]);
  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
  assert.equal(results.find((result) => result.status === 'rejected').reason.status, 409);
  assert.equal(db.prepare('SELECT count(*) AS count FROM users WHERE email = ?').get('race@example.com').count, 1);
});

test('[AC-15] Reject malformed, missing, non-text, short and overlong credentials', async () => {
  for (const email of [undefined, null, {}, [], 12, '', 'bad', 'a@@example.com', 'a b@example.com', `${'a'.repeat(250)}@example.com`]) {
    await assert.rejects(() => auth.registerUser(email, password), { status: 400 });
    await assert.rejects(() => auth.validateUser(email, password), { status: 400 });
  }
  for (const invalid of [undefined, null, {}, [], 12, '']) {
    await assert.rejects(() => auth.registerUser('valid@example.com', invalid), { status: 400 });
    await assert.rejects(() => auth.validateUser('valid@example.com', invalid), { status: 400 });
  }
  for (const invalid of ['short', 'x'.repeat(73), '😀'.repeat(19)]) {
    await assert.rejects(() => auth.registerUser('valid@example.com', invalid), { status: 400 });
  }
  await assert.rejects(() => auth.validateUser('valid@example.com', 'x'.repeat(73)), { status: 400 });
  for (const name of [{}, null, 123, 'x'.repeat(101)]) {
    await assert.rejects(() => auth.registerUser('valid@example.com', password, name), { status: 400 });
  }
  const user = await auth.registerUser('boundary@example.com', 'x'.repeat(72), '  ');
  assert.equal(user.name, user.email);
});

test('[AC-5] [AC-16] Only verified Google emails link, without changing the local password', async () => {
  const user = await auth.registerUser('link@example.com', password);
  const hash = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(user.id).password_hash;
  assert.equal(auth.signInWithGoogle(profile('link@example.com', false)), null);
  assert.equal(auth.signInWithGoogle(profile(' LINK@EXAMPLE.COM ')).id, user.id);
  assert.equal(auth.signInWithGoogle({ emails: [{ value: user.email }], _json: { email_verified: true } }).id, user.id);
  assert.equal(db.prepare('SELECT password_hash FROM users WHERE id = ?').get(user.id).password_hash, hash);
  assert.equal((await auth.validateUser(user.email, password)).id, user.id);
  assert.equal(auth.signInWithGoogle({}), null);
  assert.equal(auth.signInWithGoogle(profile('bad')), null);
  assert.equal(auth.signInWithGoogle({ _json: { email_verified: true } }), null);
});

test('[AC-13] [AC-16] Google-only users cannot gain a password by re-registering', async () => {
  const user = auth.signInWithGoogle(profile(' GOOGLE@Example.com '));
  assert.equal(user.email, 'google@example.com');
  assertSafe(user);
  assert.equal(await auth.validateUser(user.email, password), null);
  await assert.rejects(() => auth.registerUser(user.email, password), { status: 409 });
  assert.equal(db.prepare('SELECT password_hash FROM users WHERE id = ?').get(user.id).password_hash, null);
  assert.equal(auth.signInWithGoogle(profile(user.email)).id, user.id);
});

test('[AC-12] [AC-16] Legacy mixed-case accounts retain their ID; ambiguous accounts are not linked', async () => {
  const result = db.prepare('INSERT INTO users (email, password_hash, name) VALUES (?, ?, ?)')
    .run('Legacy@Example.com', await bcrypt.hash(password, 10), 'Legacy');
  assert.equal((await auth.validateUser('legacy@example.com', password)).id, result.lastInsertRowid);
  assert.equal(auth.signInWithGoogle(profile('LEGACY@example.com')).id, result.lastInsertRowid);
  await assert.rejects(() => auth.registerUser('legacy@example.com', password), { status: 409 });
  db.prepare('INSERT INTO users (email, name) VALUES (?, ?)').run('legacy@example.com', 'Ambiguous');
  assert.equal(auth.signInWithGoogle(profile('legacy@example.com')), null);
  assert.equal(await auth.validateUser('legacy@example.com', password), null);
  assert.equal(auth.findUserByEmail('legacy@example.com'), null);
  assertSafe(auth.findUserById(result.lastInsertRowid));
  assert.equal(auth.findUserById(-1), null);
});
