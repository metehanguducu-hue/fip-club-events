import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import passport from 'passport';
import { createApp } from '../app.js';
import { getDb, runMigrations } from '../db/db.js';
import { signInWithGoogle } from '../services/authService.js';

const directory = mkdtempSync(join(tmpdir(), 'club-auth-api-'));
process.env.DB_PATH = join(directory, 'test.sqlite');
runMigrations();
const db = getDb();
const server = createApp().listen(0);
const baseUrl = `http://localhost:${server.address().port}`;
after(async () => {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  db.close(); rmSync(directory, { recursive: true, force: true });
});
const cookie = (response) => response.headers.get('set-cookie')?.split(';')[0];
async function post(route, body, sessionCookie) {
  return fetch(`${baseUrl}${route}`, { method: 'POST', headers: {
    'Content-Type': 'application/json', ...(sessionCookie ? { Cookie: sessionCookie } : {})
  }, body: body === undefined ? undefined : JSON.stringify(body) });
}
async function me(sessionCookie) {
  const response = await fetch(`${baseUrl}/auth/me`, { headers: sessionCookie ? { Cookie: sessionCookie } : {} });
  assert.equal(response.headers.get('cache-control'), 'no-store');
  return (await response.json()).user;
}
function assertSafe(user) { assert.deepEqual(Object.keys(user).sort(), ['email', 'id', 'name']); }

test('[AC-4] [AC-10] [AC-12] Registration/login persist the same safe user and rotate sessions', async () => {
  const response = await post('/auth/register', { email: ' API@Example.com ', password: 'password123', name: 'API User' });
  assert.equal(response.status, 201);
  const user = (await response.json()).user;
  assertSafe(user);
  assert.equal(user.email, 'api@example.com');
  const initialCookie = cookie(response);
  assert.ok(initialCookie);
  assert.match(response.headers.get('set-cookie'), /httponly/i);
  assert.match(response.headers.get('set-cookie'), /samesite=lax/i);
  assert.equal((await me(initialCookie)).id, user.id);
  assertSafe(await me(initialCookie));
  const login = await post('/auth/login', { email: 'API@EXAMPLE.COM', password: 'password123' }, initialCookie);
  assert.equal(login.status, 200);
  assertSafe((await login.json()).user);
  const newCookie = cookie(login);
  assert.ok(newCookie);
  assert.notEqual(newCookie, initialCookie);
  assert.equal((await me(newCookie)).id, user.id);
  assert.equal(await me(initialCookie), null);
});

test('[AC-11] Wrong password and unknown account return the same 401 response', async () => {
  for (const body of [{ email: 'api@example.com', password: 'wrongpass' }, { email: 'unknown@example.com', password: 'password123' }]) {
    const response = await post('/auth/login', body);
    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), { error: 'Invalid email or password' });
  }
});

test('[AC-14] Logout invalidates the authenticated cookie and clears it', async () => {
  const login = await post('/auth/login', { email: 'api@example.com', password: 'password123' });
  const sessionCookie = cookie(login);
  assert.ok((await me(sessionCookie)).id);
  const response = await post('/auth/logout', undefined, sessionCookie);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { success: true });
  assert.match(response.headers.get('set-cookie'), /connect.sid=;/);
  assert.equal(await me(sessionCookie), null);
  assert.equal(await me(), null);
});

test('[AC-13] Duplicate registration does not overwrite an account', async () => {
  const response = await post('/auth/register', { email: ' API@example.com ', password: 'differentpass' });
  assert.equal(response.status, 409);
  assert.deepEqual(await response.json(), { error: 'User already exists' });
  assert.equal((await post('/auth/login', { email: 'api@example.com', password: 'password123' })).status, 200);
});

test('[AC-15] Invalid HTTP inputs return JSON 400 without crashing', async () => {
  for (const route of ['/auth/register', '/auth/login']) {
    for (const body of [undefined, {}, { email: {}, password: [] }, { email: 'bad', password: 'password123' }, { email: 'valid@example.com', password: 'x'.repeat(73) }]) {
      const response = await post(route, body);
      assert.equal(response.status, 400);
      assert.equal(typeof (await response.json()).error, 'string');
    }
  }
});

test('[AC-5] [AC-16] The actual Google strategy links a verified profile to the existing local ID', async () => {
  const strategy = passport._strategy('google');
  const verify = (profile) => new Promise((resolve, reject) => strategy._verify('fake-access', 'fake-refresh', profile,
    (error, user) => error ? reject(error) : resolve(user)));
  const local = await post('/auth/login', { email: 'api@example.com', password: 'password123' });
  const id = (await local.json()).user.id;
  const user = await verify({ emails: [{ value: ' API@EXAMPLE.COM ', verified: true }] });
  assert.equal(user.id, id); assertSafe(user);
  assert.equal(await verify({ emails: [{ value: 'api@example.com', verified: false }] }), false);
  const redirect = await fetch(`${baseUrl}/auth/google`, { redirect: 'manual' });
  assert.equal(redirect.status, 302);
  assert.equal(new URL(redirect.headers.get('location')).hostname, 'accounts.google.com');
});

test('[AC-13] [AC-16] HTTP registration cannot add a password to a Google-only user', async () => {
  const google = signInWithGoogle({ emails: [{ value: 'google-only@example.com', verified: true }] });
  assert.equal((await post('/auth/register', { email: google.email, password: 'password123' })).status, 409);
  assert.equal((await post('/auth/login', { email: google.email, password: 'password123' })).status, 401);
});
