import { verifiedUniversityFixture } from '../test/university-fixture.js';
import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {createApp} from '../app.js';import {runMigrations,getDb} from '../db/db.js';import {authenticateMcpToken} from '../services/toolAuthService.js';
const dir=mkdtempSync(join(tmpdir(),'mcp-http-'));process.env.DB_PATH=join(dir,'test.sqlite');runMigrations();const db=getDb();
const server=createApp().listen(0);const base=`http://localhost:${server.address().port}`;
after(async()=>{await new Promise(r=>server.close(r));db.close();rmSync(dir,{recursive:true,force:true});});
const post=(path,cookie,body={})=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:JSON.stringify(body)});
test('[AC-33] HTTP mint/revoke requires a real session; logout revokes the issued token',async()=>{
 assert.equal((await post('/auth/mcp-token')).status,401);
 assert.equal((await post('/auth/mcp-token/revoke')).status,401);
 const registered=await post('/auth/register',null,{email:'mcp-web@example.com',password:'password123'});
 const user=(await registered.json()).user;const cookie=registered.headers.get('set-cookie').split(';')[0];
 verifiedUniversityFixture(db,user.id);
 const response=await post('/auth/mcp-token',cookie,{userId:999});assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');
 const data=await response.json();assert.equal(authenticateMcpToken(data.token).id,user.id);
 await post('/auth/mcp-token/revoke',cookie);assert.throws(()=>authenticateMcpToken(data.token),{status:401});
 const next=await(await post('/auth/mcp-token',cookie)).json();await post('/auth/logout',cookie);
 assert.throws(()=>authenticateMcpToken(next.token),{status:401});assert.equal((await post('/auth/mcp-token',cookie)).status,401);
});
test('[AC-35] Health endpoint returns only a minimal readiness response',async()=>{
 const response=await fetch(base+'/health');assert.equal(response.status,200);assert.deepEqual(await response.json(),{status:'ok'});
});
