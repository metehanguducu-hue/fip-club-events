import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { getDb, runMigrations } from '../db/db.js';
import { universityStatus, requireUniversityVerification, requestUniversityCode, confirmUniversityCode } from './universityService.js';
import { createEvent, updateEvent, cancelEvent, registerUserForEvent, cancelEventRegistration } from './eventService.js';
import { issueMcpToken, authenticateMcpToken } from './toolAuthService.js';

async function withDb(run) {
  const dir = mkdtempSync(join(tmpdir(), 'university-service-'));
  process.env.DB_PATH = join(dir, 'db.sqlite'); runMigrations(); const db = getDb();
  const user = db.prepare('INSERT INTO users(email,name) VALUES(?,?)').run('personal@gmail.com','Student').lastInsertRowid;
  const other = db.prepare('INSERT INTO users(email) VALUES(?)').run('other@gmail.com').lastInsertRowid;
  const sent = [];
  const send = async (email, code) => { sent.push({ email, code }); };
  const age = () => db.prepare('UPDATE university_challenges SET created_at = created_at - 60001').run();
  try { await run({ db, user, other, sent, send, age }); }
  finally { db.close(); rmSync(dir, { recursive: true, force: true }); }
}
test('[AC-37] Gmail sign-in identity remains unchanged; university verification requires delivered proof and persists', () => withDb(async ({db,user,sent,send}) => {
  assert.deepEqual(universityStatus(user), { verified: false, email: null });
  assert.throws(() => requireUniversityVerification(user), {status:403});
  const response = await requestUniversityCode(user, ' Student@TU-SOFIA.BG ', send);
  assert.deepEqual(response, { sent: true, expiresInSeconds: 600 });
  assert.equal(JSON.stringify(response).includes(sent[0].code), false);
  assert.equal(sent[0].email, 'student@tu-sofia.bg'); assert.match(sent[0].code, /^\d{8}$/);
  const stored = db.prepare('SELECT * FROM university_challenges WHERE user_id=?').get(user);
  assert.notEqual(stored.code_hash, sent[0].code); assert.equal(stored.code_hash.length,64);
  assert.equal(stored.expires_at - stored.created_at, 600000);
  assert.throws(() => confirmUniversityCode(user, sent[0].code === '00000000' ? '11111111' : '00000000'), {status:400});
  assert.deepEqual(confirmUniversityCode(user, sent[0].code), {verified:true,email:'student@tu-sofia.bg'});
  assert.equal(requireUniversityVerification(user),undefined);
  assert.equal(db.prepare('SELECT email FROM users WHERE id=?').get(user).email,'personal@gmail.com');
  assert.equal(db.prepare('SELECT active FROM university_challenges WHERE id=?').get(stored.id).active,0);
  assert.throws(() => confirmUniversityCode(user, sent[0].code), {status:409});
  await assert.rejects(requestUniversityCode(user,'new@tu-sofia.bg',send),{status:409});
  runMigrations(); assert.equal(universityStatus(user).verified,true);
}));
test('[AC-37] Unknown actors, non-institutional domains, suffix tricks, Unicode and malformed codes fail closed', () => withDb(async ({user,send}) => {
  for (const id of [undefined,null,0,-1,'1',1.5,999999]) {
    assert.throws(()=>universityStatus(id),{status:401});
    await assert.rejects(requestUniversityCode(id,'student@tu-sofia.bg',send),{status:401});
    assert.throws(()=>confirmUniversityCode(id,'12345678'),{status:401});
  }
  for (const email of [null,undefined,{},'', 'a@gmail.com','a@sub.tu-sofia.bg','a@tu-sofia.bg.evil.com','a@tu-sofia.bg\r\nBcc:x@y.com','a@tu-sofia.bg,x@y.com','а@tu-sofia.bg','a..b@tu-sofia.bg','x'.repeat(255)+'@tu-sofia.bg']) {
    await assert.rejects(requestUniversityCode(user,email,send),{status:400});
  }
  for (const code of [undefined,null,{},12345678,'123456','123456789','abcdefgh']) assert.throws(()=>confirmUniversityCode(user,code),{status:400});
  assert.throws(()=>confirmUniversityCode(user,'12345678'),{status:400});
}));
test('[AC-37] Expiry is strict, five wrong attempts lock the challenge, and a newer code replaces the old one', () => withDb(async ({db,user,sent,send,age}) => {
  await requestUniversityCode(user,'student@tu-sofia.bg',send);
  db.prepare('UPDATE university_challenges SET expires_at=?').run(Date.now());
  assert.throws(()=>confirmUniversityCode(user,sent[0].code),{status:400});
  age(); await requestUniversityCode(user,'student@tu-sofia.bg',send);
  const correct=sent.at(-1).code, wrong=correct === '00000000' ? '11111111' : '00000000';
  for(let i=0;i<5;i++) assert.throws(()=>confirmUniversityCode(user,wrong),{status:400});
  assert.throws(()=>confirmUniversityCode(user,correct),{status:400});
  age(); await requestUniversityCode(user,'different@tu-sofia.bg',send);
  assert.throws(()=>confirmUniversityCode(user,correct),{status:400});
  assert.equal(confirmUniversityCode(user,sent.at(-1).code).email,'different@tu-sofia.bg');
}));
test('[AC-37] Failed or pending delivery never produces a usable code; late completion cannot reactivate a replaced challenge', () => withDb(async ({db,user,sent,send,age}) => {
  let failedCode;
  await assert.rejects(requestUniversityCode(user,'student@tu-sofia.bg',async(email,code)=>{failedCode=code;throw new Error('Sensitive SMTP error');}),error=>error.status===503 && !error.message.includes('Sensitive'));
  assert.throws(()=>confirmUniversityCode(user,failedCode),{status:400});
  age(); let finish, oldCode;
  const pending = requestUniversityCode(user,'student@tu-sofia.bg',async(email,code)=>{oldCode=code;await new Promise(resolve=>{finish=resolve;});});
  assert.throws(()=>confirmUniversityCode(user,oldCode),{status:400});
  age(); await requestUniversityCode(user,'replacement@tu-sofia.bg',send);
  finish(); await pending;
  assert.equal(db.prepare('SELECT count(*) AS n FROM university_challenges WHERE active=1').get().n,1);
  assert.throws(()=>confirmUniversityCode(user,oldCode),{status:400});
  assert.equal(confirmUniversityCode(user,sent.at(-1).code).email,'replacement@tu-sofia.bg');
}));
test('[AC-37] A code belongs only to its account; the same university address cannot verify two accounts', () => withDb(async ({user,other,sent,send}) => {
  await requestUniversityCode(user,'shared@tu-sofia.bg',send);
  assert.throws(()=>confirmUniversityCode(other,sent[0].code),{status:400});
  confirmUniversityCode(user,sent[0].code);
  await requestUniversityCode(other,'shared@tu-sofia.bg',send);
  assert.throws(()=>confirmUniversityCode(other,sent[1].code),{status:409});
  assert.equal(universityStatus(other).verified,false);
}));
test('[AC-37] Persistent cooldown, per-account hourly limits, per-address limits and old-row cleanup bound mail requests', () => withDb(async ({db,user,sent,send,age}) => {
  await requestUniversityCode(user,'limited@tu-sofia.bg',send);
  await assert.rejects(requestUniversityCode(user,'different@tu-sofia.bg',send),{status:429});
  for(let i=1;i<5;i++){age();await requestUniversityCode(user,'limited@tu-sofia.bg',send);}
  age();await assert.rejects(requestUniversityCode(user,'limited@tu-sofia.bg',send),{status:429});
  for(let i=0;i<5;i++){
    const id=db.prepare('INSERT INTO users(email) VALUES(?)').run(`limit${i}@gmail.com`).lastInsertRowid;
    await requestUniversityCode(id,'limited@tu-sofia.bg',send);
  }
  const extra=db.prepare('INSERT INTO users(email) VALUES(?)').run('extra@gmail.com').lastInsertRowid;
  await assert.rejects(requestUniversityCode(extra,'limited@tu-sofia.bg',send),{status:429});
  assert.equal(sent.length,10);
  db.prepare('UPDATE university_challenges SET created_at = created_at - 86400001').run();
  await requestUniversityCode(user,'limited@tu-sofia.bg',send);
  assert.equal(db.prepare('SELECT count(*) AS n FROM university_challenges').get().n,1);
}));
test('[AC-37] Invalid clocks and missing HMAC configuration fail closed without exposing codes or sending mail', async t => withDb(async ({db,user,send,sent}) => {
  const original=Date.now;
  for(const now of [NaN,Infinity,-1,8640000000000000]) {
    t.mock.method(Date,'now',()=>now);
    await assert.rejects(requestUniversityCode(user,'student@tu-sofia.bg',send),{status:503});
    assert.throws(()=>confirmUniversityCode(user,'12345678'),{status:503});
    Date.now=original;
  }
  const secret=process.env.SESSION_SECRET;
  try{
    for(const value of [undefined,'short']){
      if(value===undefined)delete process.env.SESSION_SECRET;else process.env.SESSION_SECRET=value;
      await assert.rejects(requestUniversityCode(user,'student@tu-sofia.bg',send),{status:503});
    }
    assert.equal(sent.length,0);
  }finally{process.env.SESSION_SECRET=secret;}
  // Default transport without private configuration returns a readable failure, never a code.
  await assert.rejects(requestUniversityCode(user,'student@tu-sofia.bg'),{status:503});
  assert.equal(db.prepare('SELECT delivered FROM university_challenges').get().delivered,0);
}));
test('[AC-37] Shared services gate creation/edit/registration and all MCP access; existing cancellation remains available', () => withDb(async ({db,user,send,sent}) => {
  const input={title:'Student event',description:'',date:new Date(Date.now()+3*86400000).toISOString(),location:'Campus',capacity:5};
  const event=db.prepare('INSERT INTO events(title,date,capacity,organizer_id,description,location) VALUES(?,?,?,?,?,?)').run(input.title,input.date,5,user,'','Campus').lastInsertRowid;
  db.prepare('INSERT INTO registrations(user_id,event_id) VALUES(?,?)').run(user,event);
  assert.throws(()=>createEvent(user,input),{status:403});
  assert.throws(()=>updateEvent(user,event,{title:'Blocked edit'}),{status:403});
  assert.throws(()=>registerUserForEvent(user,event),{status:403});
  assert.throws(()=>issueMcpToken(user,'signed-in-session'),{status:403});
  assert.equal(cancelEventRegistration(user,event).success,true);
  await requestUniversityCode(user,'student@tu-sofia.bg',send); confirmUniversityCode(user,sent[0].code);
  assert.ok(createEvent(user,input).id);
  assert.equal(updateEvent(user,event,{title:'Allowed edit'}).title,'Allowed edit');
  assert.equal(registerUserForEvent(user,event).success,true);
  const {token}=issueMcpToken(user,'signed-in-session'); assert.equal(authenticateMcpToken(token).id,user);
  db.prepare('DELETE FROM university_verifications WHERE user_id=?').run(user);
  assert.throws(()=>authenticateMcpToken(token),{status:403});
  assert.ok(cancelEvent(user,event).cancelled_at);
}));
