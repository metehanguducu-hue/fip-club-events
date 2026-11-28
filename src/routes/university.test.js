import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../app.js';
import { getDb, runMigrations } from '../db/db.js';

const dir=mkdtempSync(join(tmpdir(),'university-http-'));process.env.DB_PATH=join(dir,'db.sqlite');runMigrations();const db=getDb();
const messages=[];let fail=false;
const app=createApp({sendVerificationEmail:async(email,code)=>{if(fail)throw new Error('Private SMTP detail');messages.push({email,code});}});
const server=app.listen(0);const base=`http://localhost:${server.address().port}`;
after(async()=>{await new Promise(resolve=>server.close(resolve));db.close();rmSync(dir,{recursive:true,force:true});});
const call=(path,cookie,body,method='POST')=>fetch(base+path,{method,headers:{'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},...(method==='GET'?{}:{body:JSON.stringify(body)})});
async function account(email){
  const response=await call('/auth/register',null,{email,password:'password123'});assert.equal(response.status,201);
  return{cookie:response.headers.get('set-cookie').split(';')[0],user:(await response.json()).user};
}
test('[AC-37] Actual HTTP sessions verify the mailbox and unlock only their own student account',async()=>{
  for(const [path,method] of [['/auth/university','GET'],['/auth/university/request','POST'],['/auth/university/confirm','POST']])assert.equal((await call(path,null,{},method)).status,401);
  const first=await account('http-personal@gmail.com'),second=await account('http-other@gmail.com');
  let response=await call('/auth/university',first.cookie,null,'GET');assert.equal(response.headers.get('cache-control'),'private, no-store');assert.deepEqual(await response.json(),{verified:false,email:null});
  const input={title:'Verified event',date:new Date(Date.now()+3*86400000).toISOString(),location:'Campus',capacity:2};
  response=await call('/api/events',first.cookie,input);assert.equal(response.status,403);
  response=await call('/auth/mcp-token',first.cookie,{});assert.equal(response.status,403);assert.match((await response.json()).error,/Verify/);
  assert.equal((await fetch(base+'/auth/university/request',{method:'POST',headers:{Cookie:first.cookie,'Content-Type':'application/x-www-form-urlencoded'},body:'email=a@tu-sofia.bg'})).status,415);
  assert.equal((await call('/auth/university/request',first.cookie,{email:'not-school@gmail.com'})).status,400);
  response=await call('/auth/university/request',first.cookie,{email:'http-student@tu-sofia.bg',userId:second.user.id});assert.equal(response.status,200);
  const sent=messages.at(-1);assert.equal(sent.email,'http-student@tu-sofia.bg');assert.equal(JSON.stringify(await response.json()).includes(sent.code),false);
  assert.equal((await call('/auth/university/request',first.cookie,{email:sent.email})).status,429);
  assert.equal((await call('/auth/university/confirm',second.cookie,{code:sent.code,userId:first.user.id})).status,400);
  response=await call('/auth/university/confirm',first.cookie,{code:sent.code});assert.equal(response.status,200);assert.equal((await response.json()).verified,true);
  assert.equal((await call('/auth/university',second.cookie,null,'GET')).status,200);
  assert.equal((await(await call('/auth/university',second.cookie,null,'GET')).json()).verified,false);
  assert.equal((await(await call('/auth/me',first.cookie,null,'GET')).json()).user.email,'http-personal@gmail.com');
  response=await call('/api/events',first.cookie,input);assert.equal(response.status,201);const id=(await response.json()).event.id;
  assert.equal((await call(`/api/events/${id}/register`,second.cookie,{userId:first.user.id,verified:true})).status,403);
  assert.equal((await call(`/api/events/${id}/register`,first.cookie,{})).status,201);
  assert.equal((await call('/auth/mcp-token',first.cookie,{})).status,200);
  await call('/auth/logout',first.cookie,{});
  const login=await call('/auth/login',null,{email:'http-personal@gmail.com',password:'password123'});
  const restored=login.headers.get('set-cookie').split(';')[0];assert.equal((await(await call('/auth/university',restored,null,'GET')).json()).verified,true);
});
test('[AC-37] HTTP delivery failures and unexpected storage errors never return secrets or codes',async()=>{
  const {cookie}=await account('http-failure@gmail.com');fail=true;
  let response=await call('/auth/university/request',cookie,{email:'failed@tu-sofia.bg'});assert.equal(response.status,503);assert.doesNotMatch(JSON.stringify(await response.json()),/Private SMTP/);fail=false;
  db.exec('ALTER TABLE university_verifications RENAME TO temporarily_unavailable');
  try{response=await call('/auth/university',cookie,null,'GET');assert.equal(response.status,500);assert.deepEqual(await response.json(),{error:'Verification temporarily unavailable'});}
  finally{db.exec('ALTER TABLE temporarily_unavailable RENAME TO university_verifications');}
});
