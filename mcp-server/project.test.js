import { verifiedUniversityFixture } from '../src/test/university-fixture.js';
import test from 'node:test';import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {runMigrations,getDb} from '../src/db/db.js';import {issueMcpToken,revokeMcpSession} from '../src/services/toolAuthService.js';
test('[AC-34] Real MCP process rejects missing/expired/revoked and forged identities while allowing its token owner',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'mcp-process-'));process.env.DB_PATH=join(dir,'db.sqlite');runMigrations();const db=getDb();
 const event=db.prepare('INSERT INTO events(title,date,capacity) VALUES(?,?,?)').run('MCP test','2030-12-10T12:00:00Z',1).lastInsertRowid;
 verifiedUniversityFixture(db,1);
 const token=issueMcpToken(1,'process-session').token;
 const expired=issueMcpToken(1,'expired-session',Date.now()-16*60000).token;
 const revoked=issueMcpToken(1,'revoked-session').token;revokeMcpSession('revoked-session');
 const child=spawn(process.execPath,['mcp-server/server.cjs'],{env:{...process.env,GEMINI_API_KEY:''},stdio:['pipe','pipe','pipe']});
 let buffer='';const pending=new Map();let id=0;const junk=[];
 child.stdout.on('data',chunk=>{buffer+=chunk;let i;while((i=buffer.indexOf('\n'))>=0){const line=buffer.slice(0,i);buffer=buffer.slice(i+1);try{const data=JSON.parse(line);pending.get(data.id)?.(data);pending.delete(data.id);}catch{junk.push(line);}}});
 const call=(method,params={})=>new Promise((resolve,reject)=>{const next=++id;const timer=setTimeout(()=>reject(new Error('MCP response timed out')),5000);pending.set(next,value=>{clearTimeout(timer);resolve(value);});child.stdin.write(JSON.stringify({jsonrpc:'2.0',id:next,method,params})+'\n');});
 const tool=(name,args)=>call('tools/call',{name,arguments:args});
 try{
  assert.ok((await call('initialize')).result.capabilities.tools);
  assert.equal((await call('tools/list')).result.tools.length,5);
  for(const name of ['list_club_events','register_event','recommend_events']){
   for(const supplied of [undefined,expired,revoked])assert.equal((await tool(name,{userId:1,eventId:event,token:supplied})).result.isError,true);
   assert.equal((await tool(name,{userId:2,eventId:event,token})).result.isError,true);
  }
  const closed=db.prepare('INSERT INTO events(title,date,capacity) VALUES(?,?,?)').run('MCP past','2000-01-01T00:00:00Z',5).lastInsertRowid;
  const refused=(await tool('register_event',{eventId:closed,token,now:0})).result;
  assert.equal(refused.isError,true);assert.match(refused.content[0].text,/Registration is closed/);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM registrations WHERE event_id=?').get(closed).n,0);
  const result=(await tool('register_event',{eventId:event,token})).result;assert.equal(result.isError,undefined);
  assert.equal(JSON.parse(result.content[0].text).success,true);
  assert.equal((await tool('register_event',{eventId:event,token})).result.isError,true);
  const list=JSON.parse((await tool('list_club_events',{token})).result.content[0].text);
  assert.equal(list.find(row=>row.id===event).is_registered,true);
  assert.equal(JSON.parse((await tool('recommend_events',{token})).result.content[0].text).recommendations.length,0);
  const past=db.prepare('INSERT INTO events(title,date,capacity) VALUES(?,?,?)').run('PRIVATE Robotics registration','2000-01-01T00:00:00Z',5).lastInsertRowid;
  db.prepare('INSERT INTO registrations(user_id,event_id) VALUES(?,?)').run(1,past);
  const robotics=db.prepare('INSERT INTO events(title,date,capacity) VALUES(?,?,?)').run('Robotics workshop','2032-01-01T12:00:00Z',5).lastInsertRowid;
  db.prepare('INSERT INTO events(title,date,capacity) VALUES(?,?,?)').run('Culinary workshop','2031-01-01T12:00:00Z',5);
  const personalized=JSON.parse((await tool('recommend_events',{token,userContext:{useHistory:true,userId:2,history:['Culinary']}})).result.content[0].text);
  assert.equal(personalized.history.status,'applied');assert.equal(personalized.history.pastRegistrations,1);
  assert.equal(personalized.recommendations[0].id,robotics);assert.equal(personalized.recommendations[0].match_source,'history');
  assert.doesNotMatch(JSON.stringify(personalized),/PRIVATE/);
  assert.equal(db.prepare('SELECT user_id FROM registrations WHERE event_id=?').get(event).user_id,1);
  assert.deepEqual(junk,[]);
 }finally{child.stdin.end();child.kill();await new Promise(r=>child.once('exit',r));db.close();rmSync(dir,{recursive:true,force:true});}
});
