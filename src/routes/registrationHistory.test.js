import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createApp } from '../app.js';
import { getDb, runMigrations } from '../db/db.js';

const dir=mkdtempSync(join(tmpdir(),'registration-history-api-'));process.env.DB_PATH=join(dir,'db.sqlite');runMigrations();const db=getDb();
const server=createApp().listen(0);const base=`http://localhost:${server.address().port}`;
after(async()=>{await new Promise(resolve=>server.close(resolve));db.close();rmSync(dir,{recursive:true,force:true});});
const post=(url,body={},cookie)=>fetch(base+url,{method:'POST',headers:{'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:JSON.stringify(body)});
async function account(email){const response=await post('/auth/register',{email,password:'password123'});assert.equal(response.status,201);return {user:(await response.json()).user,cookie:response.headers.get('set-cookie').split(';')[0]};}
function add(title,date,user,cancelled=false){const id=db.prepare('INSERT INTO events(title,date,capacity,cancelled_at) VALUES(?,?,?,?)').run(title,date,5,cancelled?'cancelled':null).lastInsertRowid;if(user)db.prepare('INSERT INTO registrations(user_id,event_id) VALUES(?,?)').run(user,id);return id;}

test('[AC-38] HTTP history is opt-in and session-owned; forged account IDs/history cannot reveal another student',async()=>{
 const first=await account('history-first@example.com'),other=await account('history-other@example.com');
 add('PRIVATE Robotics history','2000-01-01T12:00:00Z',first.user.id);
 add('PRIVATE Culinary history','2001-01-01T12:00:00Z',other.user.id);
 add('Cancelled Culinary registration','2002-01-01T12:00:00Z',first.user.id,true);
 add('Invalid Culinary registration','bad-date',first.user.id);
 add('Future Culinary registration','2040-01-01T00:00:00Z',first.user.id);
 const culinary=add('Culinary workshop','2031-01-01T12:00:00Z'),robotics=add('Robotics workshop','2032-01-01T12:00:00Z');
 const context={interests:[],useHistory:true,userId:other.user.id,history:['Culinary']};
 let response=await post('/api/recommendations',{userContext:context,userId:first.user.id});assert.equal(response.status,401);
 response=await post('/api/recommendations',{userContext:context},first.cookie);assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'private, no-store');
 let data=await response.json();assert.equal(data.history.status,'applied');assert.equal(data.history.pastRegistrations,1);assert.equal(data.recommendations[0].id,robotics);
 assert.doesNotMatch(JSON.stringify(data),/PRIVATE|history-first@example|history-other@example/);
 response=await post('/api/recommendations',{userContext:{useHistory:true,userId:first.user.id}},other.cookie);
 data=await response.json();assert.equal(data.recommendations[0].id,culinary);
 response=await post('/api/recommendations',{userContext:{useHistory:false}},first.cookie);data=await response.json();assert.equal(Object.hasOwn(data,'history'),false);assert.equal(data.recommendations[0].id,culinary);
 assert.equal((await post('/api/recommendations',{userContext:{useHistory:'true'}},first.cookie)).status,400);
 const fresh=await account('history-empty@example.com');response=await post('/api/recommendations',{userContext:{useHistory:true}},fresh.cookie);data=await response.json();assert.equal(data.history.status,'empty');
});
