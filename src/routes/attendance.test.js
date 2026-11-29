import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../app.js';
import { getDb, runMigrations } from '../db/db.js';
import { verifiedUniversityFixture } from '../test/university-fixture.js';
const dir=mkdtempSync(join(tmpdir(),'attendance-http-'));process.env.DB_PATH=join(dir,'test.sqlite');runMigrations();const db=getDb();const server=createApp().listen(0);const base=`http://localhost:${server.address().port}`;
after(async()=>{await new Promise(resolve=>server.close(resolve));db.close();rmSync(dir,{recursive:true,force:true});});
async function account(email,proof=true){const r=await fetch(base+'/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,name:'Student <safe>',password:'password123'})});assert.equal(r.status,201);const {user}=await r.json();if(proof)verifiedUniversityFixture(db,user.id);return{user,cookie:r.headers.get('set-cookie').split(';')[0]};}
const call=(url,cookie,body)=>fetch(base+url,{method:body===undefined?'GET':'PUT',headers:{...(cookie?{Cookie:cookie}:{}),'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});

test('[AC-46] [AC-47] Real HTTP sessions control private attendance despite forged IDs; marks use the server clock, are reversible and never leak publicly',async()=>{
 const owner=await account('attendance-owner@example.com'),other=await account('attendance-other@example.com');
 const id=db.prepare('INSERT INTO events(title,date,capacity,organizer_id) VALUES(?,?,?,?)').run('Real check-in','2000-01-01T00:00:00Z',5,owner.user.id).lastInsertRowid;
 const rid=db.prepare('INSERT INTO registrations(event_id,user_id) VALUES(?,?)').run(id,other.user.id).lastInsertRowid;
 const path=`/api/events/${id}/attendance`,write=path+'/'+rid;
 assert.equal((await call(path)).status,401);assert.equal((await call(write,null,{attended:true,userId:owner.user.id})).status,401);
 assert.equal((await call(path+'?userId='+owner.user.id,other.cookie)).status,403);assert.equal((await call(write,other.cookie,{attended:true,userId:owner.user.id})).status,403);
 let r=await call(path,owner.cookie);assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'private, no-store');let data=await r.json();assert.equal(data.checkedIn,0);assert.equal(data.registrations[0].name,'Student <safe>');assert.doesNotMatch(JSON.stringify(data),/example.com|password|user_id|marked_by|google/);
 r=await call(write,owner.cookie,{attended:true,checkedInAt:'FAKE',userId:other.user.id});assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'private, no-store');assert.deepEqual(await r.json(),{success:true});
 data=await(await call(path,owner.cookie)).json();assert.equal(data.checkedIn,1);assert.ok(Number.isFinite(Date.parse(data.registrations[0].checkedInAt)));assert.notEqual(data.registrations[0].checkedInAt,'FAKE');
 assert.doesNotMatch(JSON.stringify(await(await call('/api/events',owner.cookie)).json()),/checkedIn|registrationId/);
 assert.equal((await call(write,owner.cookie,{attended:false})).status,200);assert.equal((await(await call(path,owner.cookie)).json()).checkedIn,0);
 for(const query of ['offset=-1','offset=abc','offset=0&offset=50','offset=1.5'])assert.equal((await call(path+'?'+query,owner.cookie)).status,400);
 assert.equal((await call('/api/events/no/attendance',owner.cookie)).status,400);assert.equal((await call('/api/events/999999/attendance',owner.cookie)).status,404);
 assert.equal((await call(path+'/no',owner.cookie,{attended:true})).status,400);assert.equal((await call(path+'/999999',owner.cookie,{attended:true})).status,404);assert.equal((await call(write,owner.cookie,{attended:'true'})).status,400);
 db.prepare('UPDATE events SET date=? WHERE id=?').run('2099-01-01T00:00:00Z',id);assert.equal((await call(write,owner.cookie,{attended:true,now:9999999999999})).status,409);
 db.prepare('UPDATE events SET date=?,cancelled_at=? WHERE id=?').run('2000-01-01T00:00:00Z','cancelled',id);assert.equal((await call(write,owner.cookie,{attended:true})).status,409);assert.equal((await call(path,owner.cookie)).status,200);
 db.prepare('UPDATE events SET cancelled_at=NULL WHERE id=?').run(id);db.prepare('DELETE FROM university_verifications WHERE user_id=?').run(owner.user.id);assert.equal((await call(write,owner.cookie,{attended:true})).status,403);assert.equal((await call(path,owner.cookie)).status,200);
 verifiedUniversityFixture(db,owner.user.id);
 db.exec('BEGIN; ALTER TABLE event_attendance RENAME TO missing_attendance;');
 try{for(const [url,body,error] of [[path,undefined,'Could not load attendance'],[write,{attended:true},'Could not save attendance']]){const failed=await call(url,owner.cookie,body);assert.equal(failed.status,500);assert.equal((await failed.json()).error,error);}}finally{db.exec('ROLLBACK');}
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM registrations WHERE event_id=?').get(id).n,1);
});
