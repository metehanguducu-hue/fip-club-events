import { verifiedUniversityFixture } from '../test/university-fixture.js';
import test,{after} from 'node:test';import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {GoogleGenAI} from '@google/genai';
import {getDb,runMigrations} from '../db/db.js';import * as auth from './authService.js';
import {registerUserForEvent,cancelEventRegistration} from './eventService.js';import {createRecommendationService} from './recommendation.js';
const dir=mkdtempSync(join(tmpdir(),'service-edges-'));process.env.DB_PATH=join(dir,'test.sqlite');runMigrations();const db=getDb();
after(()=>{db.close();rmSync(dir,{recursive:true,force:true});});
test('[AC-5] [AC-16] Google names default safely and a concurrent insert keeps the existing account',()=>{
 assert.equal(auth.signInWithGoogle({emails:[{value:'noname@example.com',verified:true}]}).name,'noname@example.com');
 assert.equal(auth.signInWithGoogle({emails:[{value:'blankname@example.com',verified:true}],displayName:' '}).name,'blankname@example.com');
 assert.equal(auth.findUserByEmail('noname@example.com').email,'noname@example.com');
 db.exec(`CREATE TRIGGER simulated_racing_insert BEFORE INSERT ON users WHEN NEW.email='racing-google@example.com'
 BEGIN INSERT INTO users(email,name) VALUES(NEW.email,'Concurrent Google'); SELECT RAISE(IGNORE); END;`);
 assert.equal(auth.signInWithGoogle({emails:[{value:'racing-google@example.com',verified:true}]}).name,'Concurrent Google');
 db.exec('DROP TRIGGER simulated_racing_insert');
});
test('[AC-6] A guarded delete which changes no row is rejected without falsely claiming success',()=>{
 const event=db.prepare('INSERT INTO events(title,date,capacity) VALUES(?,?,?)').run('Protected','2030-12-10T12:00:00Z',5).lastInsertRowid;
 verifiedUniversityFixture(db,1);
 registerUserForEvent(1,event);
 db.exec('CREATE TRIGGER protect_registration BEFORE DELETE ON registrations BEGIN SELECT RAISE(IGNORE); END;');
 assert.throws(()=>cancelEventRegistration(1,event),{status:409});
 assert.equal(db.prepare('SELECT count(*) AS n FROM registrations WHERE event_id=?').get(event).n,1);
 db.exec('DROP TRIGGER protect_registration');
});
test('[AC-7] Missing descriptions and equal dates are handled, including the real SDK constructor with mocked transport',async t=>{
 const key=process.env.GEMINI_API_KEY;process.env.GEMINI_API_KEY='test-only-fake-key';
 t.mock.method(globalThis,'fetch',async()=>new Response(JSON.stringify({candidates:[{content:{parts:[{text:'{"recommendations":[{"eventId":1,"reason":"Matches AI"}]}'}]}}]}),{status:200,headers:{'content-type':'application/json'}}));
 const list=[2,1].map(id=>({id,title:'AI workshop',date:'2030-12-10T12:00:00Z',capacity:5,registration_count:0,cancelled_at:null}));
 try{const response=await createRecommendationService({listEvents:()=>list})({});assert.equal(response.fallback,false);}
 finally{process.env.GEMINI_API_KEY=key;}
});
