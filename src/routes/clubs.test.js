import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';import {join} from 'node:path';import {tmpdir} from 'node:os';
import {createApp} from '../app.js';import {getDb,runMigrations} from '../db/db.js';import {verifiedUniversityFixture} from '../test/university-fixture.js';
const dir=mkdtempSync(join(tmpdir(),'clubs-http-'));process.env.DB_PATH=join(dir,'test.sqlite');runMigrations();const db=getDb();
const server=createApp().listen(0);const base=`http://localhost:${server.address().port}`;
after(async()=>{await new Promise(resolve=>server.close(resolve));db.close();rmSync(dir,{recursive:true,force:true});});
const request=(path,method='GET',body,cookie)=>fetch(base+path,{method,headers:{'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
async function account(email,verified=true){const response=await request('/auth/register','POST',{email,password:'password123',name:'Private student'});assert.equal(response.status,201);const user=(await response.json()).user;if(verified)verifiedUniversityFixture(db,user.id);return{user,cookie:response.headers.get('set-cookie').split(';')[0]};}

test('[AC-42] Club HTTP flows use real sessions, university eligibility and unique memberships without exposing the member directory',async()=>{
 const first=await account('club-owner@example.com'),member=await account('club-member@example.com'),unverified=await account('club-unverified@example.com',false);
 const created=await request('/api/clubs','POST',{name:'HTTP Robotics',description:'Public description',userId:member.user.id,organizer_id:member.user.id},first.cookie);assert.equal(created.status,201);assert.equal(created.headers.get('cache-control'),'private, no-store');const club=(await created.json()).club;assert.equal(club.is_owner,true);assert.equal(club.member_count,1);
 assert.equal(db.prepare('SELECT organizer_id FROM clubs WHERE id=?').get(club.id).organizer_id,first.user.id);
 const pub=await request('/api/clubs');assert.equal(pub.status,200);assert.equal(pub.headers.get('cache-control'),'private, no-store');const listed=await pub.json();assert.equal(listed[0].is_member,false);assert.doesNotMatch(JSON.stringify(listed),/example.com|user_id|password|organizer_id/);
 for(const [path,method] of [['/api/clubs','POST'],[`/api/clubs/${club.id}/membership`,'POST'],[`/api/clubs/${club.id}/membership`,'DELETE']])assert.equal((await request(path,method,{})).status,401);
 assert.equal((await request('/api/clubs','POST',{name:'Unverified club'},unverified.cookie)).status,403);
 assert.equal((await request(`/api/clubs/${club.id}/membership`,'POST',{verified:true},unverified.cookie)).status,403);
 assert.equal((await request('/api/clubs','POST',{name:'http robotics'},member.cookie)).status,409);
 assert.equal((await request('/api/clubs','POST',{name:''},first.cookie)).status,400);
 assert.equal((await request('/api/clubs/no/membership','POST',{},member.cookie)).status,400);
 assert.equal((await request('/api/clubs/999999/membership','POST',{},member.cookie)).status,404);
 const joined=await request(`/api/clubs/${club.id}/membership`,'POST',{userId:first.user.id},member.cookie);assert.equal(joined.status,200);assert.equal((await joined.json()).club.member_count,2);
 assert.equal((await (await request(`/api/clubs/${club.id}/membership`,'POST',{},member.cookie)).json()).club.member_count,2);
 assert.equal((await request(`/api/clubs/${club.id}/membership`,'DELETE',{},first.cookie)).status,409);
 assert.equal((await request(`/api/clubs/${club.id}/membership`,'DELETE',{userId:first.user.id},member.cookie)).status,200);
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM club_memberships WHERE club_id=? AND user_id=?').get(club.id,first.user.id).n,1);
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM club_memberships WHERE club_id=? AND user_id=?').get(club.id,member.user.id).n,0);
});
test('[AC-43] [AC-44] HTTP announces a linked owner event only to current members; forged identities and stale membership cannot authorize reads/writes',async()=>{
 const owner=await account('announcement-owner@example.com'),member=await account('announcement-member@example.com'),outsider=await account('announcement-other@example.com');
 const c=await request('/api/clubs','POST',{name:'Announcement club'},owner.cookie);const club=(await c.json()).club;
 const fields={title:'Club workshop',description:'Public',date:'2035-01-01T12:00:00Z',location:'Campus',capacity:10,clubId:club.id};
 assert.equal((await request('/api/events','POST',fields,outsider.cookie)).status,403);
 const response=await request('/api/events','POST',fields,owner.cookie);assert.equal(response.status,201);const event=(await response.json()).event;assert.equal(event.club_id,club.id);
 await request(`/api/clubs/${club.id}/membership`,'POST',{},member.cookie);
 const path=`/api/clubs/${club.id}/announcements`,body={eventId:event.id,message:'PRIVATE MEMBERS announcement <img src=x>',userId:owner.user.id};
 assert.equal((await request(path,'POST',body)).status,401);assert.equal((await request(path,'POST',body,member.cookie)).status,403);
 const published=await request(path,'POST',body,owner.cookie);assert.equal(published.status,201);assert.equal((await published.json()).success,true);
 assert.equal((await request(path)).status,401);assert.equal((await request(path+'?userId='+member.user.id,'GET',undefined,outsider.cookie)).status,403);
 const feed=await request(path,'GET',undefined,member.cookie);assert.equal(feed.status,200);assert.equal(feed.headers.get('cache-control'),'private, no-store');const data=await feed.json();assert.equal(data.total,1);assert.equal(data.announcements[0].message,body.message);assert.doesNotMatch(JSON.stringify(data),/example.com|author_id|password_hash|user_id/);
 for(const query of ['offset=-1','offset=no','offset=0&offset=20'])assert.equal((await request(path+'?'+query,'GET',undefined,member.cookie)).status,400);
 assert.equal((await request('/api/clubs/no/announcements','GET',undefined,member.cookie)).status,400);
 assert.equal((await request('/api/clubs/999999/announcements','GET',undefined,member.cookie)).status,404);
 assert.equal((await request(path,'POST',{eventId:event.id,message:''},owner.cookie)).status,400);
 assert.equal((await request(`/api/events/${event.id}`,'PATCH',{clubId:null},owner.cookie)).status,200);
 assert.equal((await request(path,'POST',body,owner.cookie)).status,403);
 await request(`/api/clubs/${club.id}/membership`,'DELETE',{},member.cookie);assert.equal((await request(path,'GET',undefined,member.cookie)).status,403);
 assert.equal((await (await request(path,'GET',undefined,owner.cookie)).json()).total,1);
 db.exec('BEGIN; ALTER TABLE clubs RENAME TO unavailable_clubs;');
 try{const failed=await request('/api/clubs');assert.equal(failed.status,500);assert.equal((await failed.json()).error,'Could not complete club request');}finally{db.exec('ROLLBACK');}
});
