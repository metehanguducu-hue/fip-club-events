import { verifiedUniversityFixture } from '../test/university-fixture.js';
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { getDb, runMigrations } from '../db/db.js';
import { issueMcpToken, authenticateMcpToken, revokeMcpSession } from './toolAuthService.js';
import { callProjectTool } from './projectToolService.js';
const directory=mkdtempSync(join(tmpdir(),'mcp-service-'));
process.env.DB_PATH=join(directory,'test.sqlite'); runMigrations(); const db=getDb();
const user=db.prepare('SELECT id FROM users LIMIT 1').get().id;
verifiedUniversityFixture(db,user);
after(()=>{db.close();rmSync(directory,{recursive:true,force:true});});

test('[AC-33] Tokens are hashed, user-bound, expire at 15 minutes and are revoked or replaced per session',()=>{
 const now=Date.now(); const first=issueMcpToken(user,'session-one',now);
 assert.equal(authenticateMcpToken(first.token,now).id,user);
 assert.equal(authenticateMcpToken(first.token,now+899999).id,user);
 assert.throws(()=>authenticateMcpToken(first.token,now+900000),{status:401});
 const stored=db.prepare('SELECT * FROM mcp_tokens').all();
 assert.equal(JSON.stringify(stored).includes(first.token),false);
 assert.equal(stored.at(-1).token_hash.length,64);
 const second=issueMcpToken(user,'session-one');
 assert.throws(()=>authenticateMcpToken(first.token),{status:401});
 assert.equal(authenticateMcpToken(second.token).id,user);
 const independent=issueMcpToken(user,'other-session');
 revokeMcpSession('session-one');
 assert.throws(()=>authenticateMcpToken(second.token),{status:401});
 assert.equal(authenticateMcpToken(independent.token).id,user);
});
test('[AC-33] Invalid token inputs, unknown users/sessions and clocks fail closed',()=>{
 for(const token of [undefined,null,'',123,{},'mcp_'+'x'.repeat(43)])assert.throws(()=>authenticateMcpToken(token),{status:401});
 for(const actor of [null,0,'1',999999])assert.throws(()=>issueMcpToken(actor,'session'),{status:401});
 for(const session of [undefined,0,'','x'.repeat(201)]){
  assert.throws(()=>issueMcpToken(user,session),{status:401}); assert.throws(()=>revokeMcpSession(session),{status:401});
 }
 for(const clock of [NaN,-1,Infinity,8640000000000000]){
  assert.throws(()=>issueMcpToken(user,'session',clock),{status:400});
  assert.throws(()=>authenticateMcpToken('x',clock),{status:400});
  assert.throws(()=>revokeMcpSession('session',clock),{status:400});
 }
});
test('[AC-33] A token cannot authorize a missing account even in an inconsistent legacy database',()=>{
 const orphan=db.prepare('INSERT INTO users(email) VALUES (?)').run('orphan@example.com').lastInsertRowid;
 verifiedUniversityFixture(db,orphan);
 const token=issueMcpToken(orphan,'orphan-session');
 db.exec('PRAGMA foreign_keys=OFF');db.prepare('DELETE FROM users WHERE id=?').run(orphan);db.exec('PRAGMA foreign_keys=ON');
 assert.throws(()=>authenticateMcpToken(token.token),{status:401});
 db.prepare('DELETE FROM mcp_tokens WHERE user_id=?').run(orphan);
});
test('[AC-34] Project tools use the token owner, preserve service capacity rules and reject impersonation',async()=>{
 const {token}=issueMcpToken(user,'tool-session');
 const other=db.prepare('SELECT id FROM users WHERE id != ? LIMIT 1').get(user).id;
 const event=db.prepare('INSERT INTO events(title,date,capacity,organizer_id) VALUES(?,?,?,?)').run('MCP future','2030-12-10T12:00:00Z',1,user).lastInsertRowid;
 for(const name of ['list_club_events','register_event','recommend_events']){
  await assert.rejects(callProjectTool(name,{userId:user,eventId:event}),{status:401});
  await assert.rejects(callProjectTool(name,{token,userId:other,eventId:event}),{status:403});
 }
 for(const args of [null,[],'bad'])await assert.rejects(callProjectTool('list_club_events',args),{status:400});
 await assert.rejects(callProjectTool('list_club_events'),{status:401});
 for(const eventId of [undefined,0,1.5,'1'])await assert.rejects(callProjectTool('register_event',{token,eventId}),{status:400});
 assert.equal((await callProjectTool('register_event',{token,userId:user,eventId:event})).success,true);
 await assert.rejects(callProjectTool('register_event',{token,eventId:event}),{status:409});
 const list=await callProjectTool('list_club_events',{token});
 assert.ok(list.some(row=>row.id===event && row.is_registered));
 assert.ok(list.every(row=>Date.parse(row.date)>Date.now() && !row.cancelled_at));
 assert.equal((await callProjectTool('recommend_events',{token})).fallback,false); // All seed events past, only future event full.
 assert.equal((await callProjectTool('recommend_events',{token,userContext:{interests:['AI']}})).recommendations.length,0);
 await assert.rejects(callProjectTool('unknown',{token}),{status:400});
});
