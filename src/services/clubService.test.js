import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getDb, runMigrations } from '../db/db.js';
import { verifiedUniversityFixture } from '../test/university-fixture.js';
import { getClubsForUser, createClub, joinClub, leaveClub, validateEventClub, publishClubAnnouncement, getClubAnnouncements } from './clubService.js';
import { createEvent, updateEvent, cancelEvent, registerUserForEvent } from './eventService.js';
const dir=mkdtempSync(join(tmpdir(),'clubs-service-'));process.env.DB_PATH=join(dir,'test.sqlite');runMigrations();const db=getDb();
after(()=>{db.close();rmSync(dir,{recursive:true,force:true});});
const NOW=Date.parse('2030-01-01T12:00:00Z');let sequence=0;
function user(name,verified=true){const id=db.prepare('INSERT INTO users(name,email,password_hash) VALUES(?,?,?)').run(name,`private-${++sequence}@example.com`,'private-hash').lastInsertRowid;if(verified)verifiedUniversityFixture(db,id);return id;}
const owner=user('Owner'),member=user('Member'),other=user('Other'),unverified=user('Unverified',false);
const club=()=>createClub(owner,{name:`Club ${++sequence}`,description:'Public club description'});
const fields=(extra={})=>({title:'Club robotics event',description:'Public description',date:'2035-01-01T12:00:00Z',capacity:100,location:'Lab 301',...extra});

test('[AC-42] Public club directory has counts and caller flags without personal records; creating a club atomically joins its verified owner',()=>{
 const created=createClub(owner,{name:'  Ｒｏｂｏｔｉｃｓ   Club  ',organizer_id:other,userId:other});
 assert.equal(created.name,'Robotics Club');assert.equal(created.description,'');assert.equal(created.member_count,1);assert.equal(created.is_member,true);assert.equal(created.is_owner,true);
 const pub=getClubsForUser().find(row=>row.id===created.id);assert.equal(pub.is_member,false);assert.equal(pub.is_owner,false);
 const own=getClubsForUser(owner).find(row=>row.id===created.id);assert.equal(own.is_owner,true);
 assert.deepEqual(Object.keys(pub).sort(),['description','id','is_member','is_owner','member_count','name']);assert.doesNotMatch(JSON.stringify(pub),/private-|password|organizer_id|user_id/);
 assert.throws(()=>createClub(other,{name:'robotics club'}),{status:409});
 for(const actor of [0,-1,1.5,'1',999999]){assert.throws(()=>getClubsForUser(actor),{status:401});assert.throws(()=>createClub(actor,{name:'Valid club'}),{status:401});}
 assert.throws(()=>createClub(unverified,{name:'Unverified club'}),{status:403});
});
test('[AC-42] Invalid club fields and normalized names fail without partial rows; an insertion failure rolls back owner membership too',()=>{
 const before=db.prepare('SELECT COUNT(*) AS n FROM clubs').get().n;
 for(const input of [null,[],{},'name',{name:7},{name:'ab'},{name:'a'.repeat(121)},{name:'e\u0301x'},{name:'ﬃ'.repeat(41)},{name:'Valid',description:[]},{name:'Valid',description:'x'.repeat(1001)}])assert.throws(()=>createClub(owner,input),{status:400});
 db.exec(`CREATE TRIGGER simulated_membership_failure BEFORE INSERT ON club_memberships BEGIN SELECT RAISE(ABORT,'simulated database failure'); END;`);
 try{assert.throws(()=>createClub(owner,{name:'Rollback owner membership'}),/simulated database failure/);}finally{db.exec('DROP TRIGGER simulated_membership_failure');}
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM clubs').get().n,before);
});
test('[AC-42] Membership is unique, session-owned and separate from event registrations; leaving works after proof removal and cannot remove the organizer',()=>{
 const c=club();const event=createEvent(owner,fields({clubId:c.id}),NOW);
 registerUserForEvent(member,event.id,NOW);
 assert.equal(joinClub(member,c.id).member_count,2);assert.equal(joinClub(member,c.id).member_count,2);
 assert.equal(getClubsForUser(member).find(row=>row.id===c.id).is_member,true);
 assert.throws(()=>joinClub(unverified,c.id),{status:403});assert.throws(()=>joinClub(null,c.id),{status:401});
 assert.throws(()=>joinClub(member,0),{status:400});assert.throws(()=>joinClub(member,999999),{status:404});
 assert.throws(()=>leaveClub(owner,c.id),{status:409});assert.throws(()=>leaveClub(null,c.id),{status:401});
 db.prepare('DELETE FROM university_verifications WHERE user_id=?').run(member);
 try{assert.deepEqual(leaveClub(member,c.id),{success:true,clubId:c.id});assert.equal(leaveClub(member,c.id).success,true);}finally{verifiedUniversityFixture(db,member);}
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM registrations WHERE user_id=? AND event_id=?').get(member,event.id).n,1);
 assert.equal(getClubsForUser(owner).find(row=>row.id===c.id).member_count,1);
 assert.equal(getClubsForUser(member).find(row=>row.id===c.id).is_member,false);
});
test('[AC-43] Club affiliation is optional and only the club owner may create/link/reassign their own event',()=>{
 const c=club(),foreign=createClub(other,{name:`Other ${++sequence}`});
 assert.equal(validateEventClub(null),null);assert.equal(validateEventClub(owner,c.id),c.id);
 assert.throws(()=>validateEventClub(null,c.id),{status:401});assert.throws(()=>validateEventClub(other,c.id),{status:403});
 for(const clubId of [0,-1,'1',false,[],{}])assert.throws(()=>createEvent(owner,fields({clubId}),NOW),{status:400});
 assert.throws(()=>createEvent(owner,fields({clubId:foreign.id}),NOW),{status:403});assert.throws(()=>createEvent(owner,fields({clubId:999999}),NOW),{status:404});
 const event=createEvent(owner,fields(),NOW);assert.equal(event.club_id,null);
 const linked=updateEvent(owner,event.id,{clubId:c.id},NOW);assert.equal(linked.club_id,c.id);assert.equal(linked.organizer_id,owner);
 assert.equal(updateEvent(owner,event.id,{title:'Still linked'},NOW).club_id,c.id);
 assert.throws(()=>updateEvent(owner,event.id,{clubId:foreign.id},NOW),{status:403});
 assert.equal(updateEvent(owner,event.id,{clubId:null},NOW).club_id,null);
 assert.equal(createEvent(owner,fields({clubId:c.id}),NOW).club_id,c.id);
});
test('[AC-44] Only a verified club owner can publish a real upcoming linked event; rejected broadcasts make no rows',()=>{
 const c=club(),foreign=createClub(other,{name:`Foreign ${++sequence}`});
 const linked=createEvent(owner,fields({clubId:c.id}),NOW),unlinked=createEvent(owner,fields(),NOW),wrongClub=createEvent(owner,fields({clubId:club().id}),NOW);
 const foreignEvent=createEvent(other,fields({clubId:foreign.id}),NOW);
 assert.throws(()=>publishClubAnnouncement(member,c.id,{eventId:linked.id,message:'Forged'}),{status:403});
 assert.throws(()=>publishClubAnnouncement(null,c.id,{}),{status:401});
 for(const input of [null,[],{},'bad',{eventId:'1',message:'Bad'},{eventId:0,message:'Bad'},{eventId:linked.id,message:[]},{eventId:linked.id,message:''},{eventId:linked.id,message:'x'.repeat(1001)}])assert.throws(()=>publishClubAnnouncement(owner,c.id,input,NOW),{status:400});
 assert.throws(()=>publishClubAnnouncement(owner,c.id,{eventId:999999,message:'Missing'},NOW),{status:404});
 for(const eventId of [unlinked.id,wrongClub.id,foreignEvent.id])assert.throws(()=>publishClubAnnouncement(owner,c.id,{eventId,message:'Wrong club'},NOW),{status:403});
 for(const now of [NaN,Infinity,-1,0.5,Number.MAX_SAFE_INTEGER+1,Date.parse(linked.date)])assert.throws(()=>publishClubAnnouncement(owner,c.id,{eventId:linked.id,message:'Closed'},now),{status:409});
 for(const date of ['bad-date','2000-01-01T00:00:00Z']){
  db.prepare('UPDATE events SET date=? WHERE id=?').run(date,linked.id);
  assert.throws(()=>publishClubAnnouncement(owner,c.id,{eventId:linked.id,message:'Closed'},NOW),{status:409});
 }
 db.prepare('UPDATE events SET date=?,cancelled_at=? WHERE id=?').run(fields().date,'cancelled',linked.id);
 assert.throws(()=>publishClubAnnouncement(owner,c.id,{eventId:linked.id,message:'Cancelled'},NOW),{status:409});
 db.prepare('UPDATE events SET cancelled_at=NULL WHERE id=?').run(linked.id);
 db.prepare('DELETE FROM university_verifications WHERE user_id=?').run(owner);
 try{assert.throws(()=>publishClubAnnouncement(owner,c.id,{eventId:linked.id,message:'Not verified'},NOW),{status:403});}finally{verifiedUniversityFixture(db,owner);}
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM club_announcements WHERE club_id=?').get(c.id).n,0);
 assert.equal(publishClubAnnouncement(owner,c.id,{eventId:linked.id,message:'  Welcome members!  ',userId:other}).success,true);
 assert.equal(getClubAnnouncements(owner,c.id).announcements[0].message,'Welcome members!');
});
test('[AC-44] Member-only feed is paginated newest-first and exposes public event details, never member/author emails or credentials',()=>{
 const c=club(),event=createEvent(owner,fields({clubId:c.id}),NOW);joinClub(member,c.id);
 assert.deepEqual(getClubAnnouncements(member,c.id).announcements,[]);
 for(let i=0;i<23;i++)publishClubAnnouncement(owner,c.id,{eventId:event.id,message:`Message ${i}`},NOW);
 const first=getClubAnnouncements(member,c.id);assert.equal(first.total,23);assert.equal(first.limit,20);assert.equal(first.offset,0);assert.equal(first.hasMore,true);assert.equal(first.announcements.length,20);assert.equal(first.announcements[0].message,'Message 22');
 const last=getClubAnnouncements(member,c.id,'20');assert.equal(last.announcements.length,3);assert.equal(last.hasMore,false);assert.equal(last.announcements[0].message,'Message 2');
 assert.equal(getClubAnnouncements(member,c.id,'0').offset,0);assert.deepEqual(getClubAnnouncements(member,c.id,100).announcements,[]);
 assert.doesNotMatch(JSON.stringify(first),/private-|password|user_id|author_id|name_key|organizer_id|university/);
 assert.deepEqual(Object.keys(first.announcements[0]).sort(),['currentClubId','eventCancelledAt','eventDate','eventId','eventLocation','eventTitle','id','message','publishedAt']);
 assert.throws(()=>getClubAnnouncements(other,c.id),{status:403});assert.throws(()=>getClubAnnouncements(null,c.id),{status:401});assert.throws(()=>getClubAnnouncements(member,999999),{status:404});
 for(const offset of [null,-1,0.5,NaN,Infinity,1000001,'-1','01','1e2','10000000',[],{}])assert.throws(()=>getClubAnnouncements(member,c.id,offset),{status:400});
 updateEvent(owner,event.id,{title:'Fresh title',clubId:null},NOW);assert.equal(getClubAnnouncements(member,c.id).announcements[0].eventTitle,'Fresh title');assert.equal(getClubAnnouncements(member,c.id).announcements[0].currentClubId,null);
 cancelEvent(owner,event.id,NOW);assert.ok(getClubAnnouncements(member,c.id).announcements[0].eventCancelledAt);
 leaveClub(member,c.id);assert.throws(()=>getClubAnnouncements(member,c.id),{status:403});
 assert.equal(joinClub(member,c.id).is_member,true);assert.equal(getClubAnnouncements(member,c.id).total,23,'Current members can read the retained club feed; it is not a delivery/receipt log');
});
