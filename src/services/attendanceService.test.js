import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { getDb, runMigrations } from '../db/db.js';
import { verifiedUniversityFixture } from '../test/university-fixture.js';
import { getEventAttendance as readAttendance, setEventAttendance } from './attendanceService.js';
import { getEventAttendees, getEventsForUser, cancelEventRegistration } from './eventService.js';
const dir=mkdtempSync(join(tmpdir(),'attendance-service-'));process.env.DB_PATH=join(dir,'test.sqlite');runMigrations();const db=getDb();
after(()=>{db.close();rmSync(dir,{recursive:true,force:true});});
const NOW=Date.parse('2030-01-01T12:00:00Z');let seq=0;
const getEventAttendance=(actor,id,offset=0,now=NOW)=>readAttendance(actor,id,offset,now);
function user(name='Student',proof=true){const id=db.prepare('INSERT INTO users(name,email,password_hash) VALUES(?,?,?)').run(name,`private-${++seq}@example.com`,'private-hash').lastInsertRowid;if(proof)verifiedUniversityFixture(db,id);return id;}
const owner=user('Organizer'),other=user('Other'),unverified=user('Unverified',false);
function event(date=new Date(NOW).toISOString(),actor=owner){return db.prepare('INSERT INTO events(title,date,capacity,organizer_id) VALUES(?,?,?,?)').run('Attendance event',date,100,actor).lastInsertRowid;}
const reg=(e,u=user())=>db.prepare('INSERT INTO registrations(event_id,user_id) VALUES(?,?)').run(e,u).lastInsertRowid;

test('[AC-46] Attendance is private to the stored organizer, paginated and initially unmarked; public discovery and old roster contain no check-ins',()=>{
 const id=event();for(let i=0;i<53;i++)reg(id,user(i===0?null:i===1?' ':i===2?'private@example.com':i===3?'<img src=x>':`Student ${i}`));
 let page=getEventAttendance(owner,id);assert.equal(page.total,53);assert.equal(page.checkedIn,0);assert.equal(page.canMark,true);assert.equal(page.reason,null);assert.equal(page.offset,0);assert.equal(page.limit,50);assert.equal(page.hasMore,true);assert.equal(page.registrations.length,50);
 assert.deepEqual(page.registrations.slice(0,3).map(r=>r.name),['Student','Student','Student']);assert.equal(page.registrations[3].name,'<img src=x>');
 assert.deepEqual(Object.keys(page.registrations[0]).sort(),['checkedInAt','name','registeredAt','registrationId']);assert.equal(page.registrations[0].checkedInAt,null);
 assert.doesNotMatch(JSON.stringify(page),/private-|@example|password|user_id|marked_by|university_email/);
 assert.equal(getEventAttendance(owner,id,'0').offset,0);page=getEventAttendance(owner,id,'50');assert.equal(page.registrations.length,3);assert.equal(page.hasMore,false);assert.equal(page.registrations[0].name,'Student 50');assert.equal(getEventAttendance(owner,id,100).registrations.length,0);
 const empty=event();assert.deepEqual(getEventAttendance(owner,empty).registrations,[]);
 for(const actor of [null,0,-1,'1',1.5,999999])assert.throws(()=>getEventAttendance(actor,id),{status:401});
 assert.throws(()=>getEventAttendance(other,id),{status:403});
 for(const bad of [0,-1,'1',NaN,1.5])assert.throws(()=>getEventAttendance(owner,bad),{status:400});
 assert.throws(()=>getEventAttendance(owner,999999),{status:404});
 for(const offset of [null,-1,0.1,NaN,Infinity,1000001,'01','-1','1e2','10000000',[],{}])assert.throws(()=>getEventAttendance(owner,id,offset),{status:400});
 assert.doesNotMatch(JSON.stringify(getEventAttendees(owner,id)),/checkedIn|registrationId/);assert.doesNotMatch(JSON.stringify(getEventsForUser(owner,NOW)),/checkedIn|marked_by/);
});

test('[AC-47] Only the verified event owner explicitly marks a registration in that event; exact start is included, repeat saves preserve time and corrections do not change registrations',()=>{
 const id=event(),person=user(),rid=reg(id,person),foreign=event(),foreignRid=reg(foreign);
 const before=db.prepare('SELECT * FROM registrations WHERE id=?').get(rid);
 assert.deepEqual(setEventAttendance(owner,id,rid,{attended:true,userId:other,checkedInAt:'invented'},NOW),{success:true});
 let row=getEventAttendance(owner,id,0,NOW).registrations[0];assert.equal(row.checkedInAt,new Date(NOW).toISOString());assert.equal(getEventAttendance(owner,id).checkedIn,1);
 setEventAttendance(owner,id,rid,{attended:true},NOW+1000);assert.equal(getEventAttendance(owner,id).registrations[0].checkedInAt,new Date(NOW).toISOString());assert.equal(db.prepare('SELECT marked_by FROM event_attendance WHERE registration_id=?').get(rid).marked_by,owner);
 assert.throws(()=>setEventAttendance(other,id,rid,{attended:true},NOW),{status:403});assert.throws(()=>setEventAttendance(null,id,rid,{attended:true},NOW),{status:401});
 assert.throws(()=>setEventAttendance(owner,id,foreignRid,{attended:true},NOW),{status:404});assert.throws(()=>setEventAttendance(owner,id,999999,{attended:false},NOW),{status:404});
 for(const ridValue of [0,-1,'1',NaN,1.5])assert.throws(()=>setEventAttendance(owner,id,ridValue,{attended:true},NOW),{status:400});
 for(const input of [null,[],{},'bad',{attended:1},{attended:'true'},{attended:null}])assert.throws(()=>setEventAttendance(owner,id,rid,input,NOW),{status:400});
 setEventAttendance(owner,id,rid,{attended:false},NOW);setEventAttendance(owner,id,rid,{attended:false},NOW);assert.equal(getEventAttendance(owner,id).checkedIn,0);assert.equal(getEventAttendance(owner,id).registrations[0].checkedInAt,null);
 assert.deepEqual(db.prepare('SELECT * FROM registrations WHERE id=?').get(rid),before);assert.equal(getEventAttendees(owner,id).total,1);assert.equal(getEventsForUser(person,NOW).find(e=>e.id===id).is_registered,true);
 setEventAttendance(owner,id,rid,{attended:true},NOW);runMigrations();assert.equal(getEventAttendance(owner,id).checkedIn,1,'Check-in survives repeat startup');
 // The FK prevents any orphan mark if the underlying registration is ever removed.
 db.prepare('DELETE FROM registrations WHERE id=?').run(rid);assert.equal(getEventAttendance(owner,id).checkedIn,0);assert.equal(getEventAttendance(owner,id).total,0);
});

test('[AC-47] Future/cancelled/invalid-clock events fail closed; proof removal keeps read access and retained marks but blocks writes',()=>{
 const id=event(new Date(NOW+1).toISOString()),rid=reg(id);
 assert.match(getEventAttendance(owner,id,0,NOW).reason,/opens/);assert.equal(getEventAttendance(owner,id,0,NOW).canMark,false);
 for(const attended of [true,false])assert.throws(()=>setEventAttendance(owner,id,rid,{attended},NOW),{status:409});
 db.prepare('UPDATE events SET date=? WHERE id=?').run(new Date(NOW).toISOString(),id);
 for(const now of [NaN,Infinity,-1,0.5,8640000000000001,Number.MAX_SAFE_INTEGER+1]){assert.equal(getEventAttendance(owner,id,0,now).canMark,false);assert.throws(()=>setEventAttendance(owner,id,rid,{attended:true},now),{status:409});}
 db.prepare('UPDATE events SET date=? WHERE id=?').run('invalid',id);assert.match(getEventAttendance(owner,id).reason,/invalid/);assert.throws(()=>setEventAttendance(owner,id,rid,{attended:true},NOW),{status:409});
 db.prepare('UPDATE events SET date=? WHERE id=?').run(new Date(NOW-1).toISOString(),id);setEventAttendance(owner,id,rid,{attended:true},NOW);
 db.prepare('UPDATE events SET cancelled_at=? WHERE id=?').run('legacy-cancelled',id);assert.match(getEventAttendance(owner,id).reason,/cancelled/);assert.equal(getEventAttendance(owner,id).checkedIn,1);
 for(const attended of [true,false])assert.throws(()=>setEventAttendance(owner,id,rid,{attended},NOW),{status:409});
 db.prepare('UPDATE events SET cancelled_at=NULL WHERE id=?').run(id);db.prepare('DELETE FROM university_verifications WHERE user_id=?').run(owner);
 try{assert.match(getEventAttendance(owner,id).reason,/Verify/);assert.equal(getEventAttendance(owner,id).checkedIn,1);assert.throws(()=>setEventAttendance(owner,id,rid,{attended:false},NOW),{status:403});}finally{verifiedUniversityFixture(db,owner);}
 const unverifiedEvent=event(undefined,unverified),unverifiedRid=reg(unverifiedEvent);assert.throws(()=>setEventAttendance(unverified,unverifiedEvent,unverifiedRid,{attended:true},NOW),{status:403});
 // A future registration cancelled by its participant must never leave or gain a check-in.
 const future=event('2035-01-01T00:00:00Z'),member=user();reg(future,member);cancelEventRegistration(member,future,NOW);assert.equal(getEventAttendance(owner,future).total,0);
});

test('[AC-47] Failed writes roll back and can be retried without reporting a false check-in',()=>{
 const id=event(),rid=reg(id);
 db.exec("CREATE TRIGGER attendance_write_failure BEFORE INSERT ON event_attendance BEGIN SELECT RAISE(ABORT,'simulated failure'); END;");
 try{assert.throws(()=>setEventAttendance(owner,id,rid,{attended:true},NOW),/simulated failure/);}finally{db.exec('DROP TRIGGER attendance_write_failure');}
 assert.equal(getEventAttendance(owner,id).checkedIn,0);setEventAttendance(owner,id,rid,{attended:true},NOW);assert.equal(getEventAttendance(owner,id).checkedIn,1);
});
