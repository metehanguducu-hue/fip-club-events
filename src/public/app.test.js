import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';
import {readFileSync} from 'node:fs';import {fileURLToPath} from 'node:url';
class Element {
 constructor(){this.children=[];this.listeners=new Map();this.value='';this.hidden=false;this.disabled=false;this.elements=[];this.attributes={};this._text='';this.innerHTML='';}
 addEventListener(name,fn){this.listeners.set(name,fn);}
 set textContent(value){this._text=String(value);this.children=[];}
 get textContent(){return this._text+this.children.map(c=>c.textContent).join('');}
 setAttribute(k,v){this.attributes[k]=v;}
 getAttribute(k){return this.attributes[k];}
 appendChild(child){this.children.push(child);}
 append(...children){this.children.push(...children);}
 replaceChildren(){this.children=[];this._text='';}
 focus(){this.focused=true;}
 reset(){this.value='';}
}
test('[AC-18] [AC-28] Actual dashboard module handles sign-in, registration, interests, safe cards, token access and logout',async()=>{
 const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
 for(const id of ['email','password','eventTitle','recommendationInterests'])assert.match(html,new RegExp('label for="'+id+'"'));
 const elements=new Map([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],new Element()]));
 const by=id=>elements.get(id);let current=null;let registered=false;let fail=false;let requestBody;let copied;
 const event={id:1,title:'AI <safe>',description:'AI topic',location:'Campus',date:'2030-12-10T12:00:00Z',capacity:5,registration_count:0,organizer_id:2};
 const fetch=async(url,options={})=>{
  if(fail)throw new Error('Offline');requestBody=options.body?JSON.parse(options.body):{};
  let data={};
  if(url==='/auth/university')data={verified:true,email:'student@tu-sofia.bg'};
  else if(url==='/auth/me')data={user:current};
  else if(url==='/auth/login'||url==='/auth/register'){current={id:1,name:'Student'};data={user:current};}
  else if(url==='/auth/logout')current=null;
  else if(url==='/api/events')data=[{...event,is_registered:registered,registration_count:registered?1:0}];
  else if(url==='/api/events/1/register')registered=true;
  else if(url==='/api/recommendations')data={fallback:false,recommendations:[{...event,reason:'Matches <img src=x>'}]};
  else if(url==='/auth/mcp-token')data={token:'test-only-token',expiresAt:'2030-01-01T00:00:00Z'};
  return{ok:true,json:async()=>data};
 };
 const context=vm.createContext({document:{getElementById:id=>{assert.ok(elements.has(id),id);return by(id);},createElement:()=>new Element()},
  window:{location:{search:'',href:''}},navigator:{clipboard:{writeText:async token=>{copied=token;}}},fetch,TextEncoder,URLSearchParams,Intl});
 const file=fileURLToPath(new URL('./app.js',import.meta.url));
 await new vm.Script('(async()=>{'+readFileSync(file,'utf8')+'\n})()', {filename:file,lineOffset:0}).runInContext(context);
 const fire=async(id,type='click',extra={})=>by(id).listeners.get(type)({preventDefault(){},...extra});
 assert.equal(by('authStatus').textContent,'Not signed in');
 await fire('showLoginBtn');assert.equal(by('email').focused,true);
 await fire('toggleAuthBtn');assert.equal(by('authTitle').textContent,'Create your account');
 await fire('toggleAuthBtn');by('email').value='student@example.com';by('password').value='password123';
 await fire('authForm','submit');assert.equal(by('authStatus').textContent,'Signed in as Student');
 assert.equal(by('mcpPanel').hidden,false);
 const button={disabled:false,dataset:{eventId:'1'},textContent:''};
 await fire('eventsContainer','click',{target:{closest:selector=>selector.startsWith('.btn-register')?button:null}});
 assert.equal(registered,true);assert.match(by('eventsContainer').innerHTML,/Registered/);
 by('recommendationInterests').value='AI, Coding';await fire('recommendationForm','submit');
 assert.deepEqual(requestBody,{userContext:{interests:['AI','Coding']}});
 assert.match(by('recommendationsResult').textContent,/Matches <img src=x>/);
 assert.equal(by('recommendationsResult').innerHTML,'');
 by('recommendationInterests').value='A,B,C,D,E,F,G';await fire('recommendationForm','submit');
 assert.match(by('recommendationsResult').textContent,/six interests/);
 await fire('recommendationInterests','input');assert.match(by('recommendationsResult').textContent,/Choose/);
 await fire('createMcpToken');await fire('copyMcpToken');assert.equal(copied,'test-only-token');
 await fire('revokeMcpToken');assert.match(by('mcpStatus').textContent,/revoked/);
 fail=true;by('recommendationInterests').value='AI';await fire('recommendationForm','submit');assert.match(by('recommendationsResult').textContent,/Could not load/);
 await fire('createMcpToken');assert.match(by('mcpStatus').textContent,/Offline/);
 fail=false;await fire('logoutBtn');assert.equal(by('authStatus').textContent,'Not signed in');assert.equal(by('mcpPanel').hidden,true);
});


test('[AC-36] Dashboard closes past, exact-start and malformed dates while preserving Registered and future actions', async () => {
 const now=Date.parse('2030-01-01T12:00:00Z');
 const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
 const elements=new Map([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],new Element()]));
 const dates=[new Date(now-1).toISOString(),new Date(now).toISOString(),'invalid',new Date(now+1).toISOString(),new Date(now-1).toISOString()];
 const events=dates.map((date,index)=>({id:index+1,title:'Event '+index,date,capacity:5,registration_count:index===4?1:0,is_registered:index===4,organizer_id:2}));
 const context=vm.createContext({document:{getElementById:id=>elements.get(id),createElement:()=>new Element()},window:{location:{search:'',href:''}},
  navigator:{clipboard:{}},fetch:async url=>({ok:true,json:async()=>url==='/auth/me'?{user:{id:1,name:'Student'}}:url==='/auth/university'?{verified:true,email:'student@tu-sofia.bg'}:events}),
  Date:class extends Date {static now(){return now;}},TextEncoder,URLSearchParams,Intl});
 const file=fileURLToPath(new URL('./app.js',import.meta.url));
 await new vm.Script('(async()=>{'+readFileSync(file,'utf8')+'\n})()',{filename:file,lineOffset:0}).runInContext(context);
 const cards=elements.get('eventsContainer').innerHTML;
 const button=id=>cards.match(new RegExp('<button class="btn-register" data-event-id="'+id+'"[^>]*>[^<]*<\\/button>'))?.[0];
 for(const id of [1,2,3]){assert.match(button(id),/disabled/);assert.match(button(id),/Registration closed/);}
 assert.doesNotMatch(button(4),/disabled/);assert.match(button(4),/>Register</);
 assert.match(button(5),/disabled/);assert.match(button(5),/>Registered</);
});

test('[AC-37] Dashboard shows verification, handles mail/code errors and unlocks student actions only after server confirmation',async()=>{
 const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
 for(const id of ['universityEmail','universityCode'])assert.match(html,new RegExp('label for="'+id+'"'));
 const elements=new Map([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],new Element()]));const by=id=>elements.get(id);
 let verified=false, failStatus=false,failSend=false,failConfirm=false;const calls=[];
 const events=[{id:1,title:'Available event',description:'',location:'Campus',date:'2030-12-10T12:00:00Z',capacity:5,registration_count:0,organizer_id:1}];
 const fetch=async(url,options={})=>{
  calls.push([url,options]);let data={};let ok=true;
  if(url==='/auth/me')data={user:{id:1,name:'Student'}};
  else if(url==='/auth/university'){if(failStatus)throw new Error('Offline');data={verified,email:verified?'student@tu-sofia.bg':null};}
  else if(url==='/api/events')data=events;
  else if(url==='/auth/university/request'){ok=!failSend;data=ok?{sent:true}:{error:'Please wait one minute'};}
  else if(url==='/auth/university/confirm'){ok=!failConfirm;if(ok)verified=true;data=ok?{verified:true,email:'student@tu-sofia.bg'}:{error:'Code is incorrect or expired'};}
  return{ok,json:async()=>data};
 };
 const context=vm.createContext({document:{getElementById:id=>by(id),createElement:()=>new Element()},window:{location:{search:'',href:''}},navigator:{clipboard:{}},fetch,TextEncoder,URLSearchParams,Intl});
 const file=fileURLToPath(new URL('./app.js',import.meta.url));
 await new vm.Script('(async()=>{'+readFileSync(file,'utf8')+'\n})()',{filename:file}).runInContext(context);
 const fire=async(id,type='click',extra={})=>by(id).listeners.get(type)({preventDefault(){},...extra});
 assert.equal(by('universityPanel').hidden,false);assert.equal(by('createEventPanel').hidden,true);assert.equal(by('mcpPanel').hidden,true);
 assert.match(by('eventsContainer').innerHTML,/Verify university email/);assert.doesNotMatch(by('eventsContainer').innerHTML,/data-action="edit"/);
 assert.match(by('eventsContainer').innerHTML,/data-action="ask-cancel"/,'Existing organizer can cancel while awaiting verification');
 const button={disabled:false,dataset:{eventId:'1'}};
 await fire('eventsContainer','click',{target:{closest:selector=>selector.startsWith('.btn-register')?button:null}});
 assert.equal(by('universityEmail').focused,true);assert.equal(calls.some(([url])=>url.endsWith('/register')),false);
 by('universityEmail').value='student@tu-sofia.bg';failSend=true;await fire('universityEmailForm','submit');assert.match(by('universityMessage').textContent,/wait one minute/);
 failSend=false;await fire('universityEmailForm','submit');assert.match(by('universityMessage').textContent,/Code sent/);assert.equal(by('universityCode').focused,true);
 const request=calls.findLast(([url])=>url==='/auth/university/request');assert.deepEqual(JSON.parse(request[1].body),{email:'student@tu-sofia.bg'});
 by('universityCode').value='12345678';failConfirm=true;await fire('universityCodeForm','submit');assert.match(by('universityMessage').textContent,/incorrect/);assert.equal(by('createEventPanel').hidden,true);
 failConfirm=false;await fire('universityCodeForm','submit');assert.equal(by('universityCode').value,'');assert.match(by('universityStatus').textContent,/Verified university address/);
 assert.equal(by('universityForms').hidden,true);assert.equal(by('mcpPanel').hidden,false);assert.equal(by('createEventPanel').hidden,false);assert.match(by('eventsContainer').innerHTML,/>Register</);
 assert.equal(by('confirmUniversityCode').disabled,false);assert.equal(by('universityCodeForm').attributes['aria-busy'],'false');
 await fire('logoutBtn');assert.equal(by('universityPanel').hidden,true);assert.equal(by('mcpPanel').hidden,true);
 // A failed verification lookup preserves sign-in but never enables gated features.
 failStatus=true;by('email').value='student@gmail.com';by('password').value='password123';
 // login fetch response must include the account just like the real endpoint.
 const original=context.fetch;context.fetch=async(url,options)=>url==='/auth/login'?{ok:true,json:async()=>({user:{id:1,name:'Student'}})}:original(url,options);
 await fire('authForm','submit');assert.match(by('authStatus').textContent,/Signed in/);assert.match(by('universityStatus').textContent,/Could not check/);assert.equal(by('createEventPanel').hidden,true);
});

test('[AC-38] Actual dashboard opts in to private history, reports empty/unavailable states and clears stale results on change/logout',async()=>{
 const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');assert.match(html,/label for="useRegistrationHistory"/);
 const elements=new Map([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],new Element()]));const by=id=>elements.get(id);
 let signed=true,status='applied',payload,pending=false,finish;
 const sample={id:1,title:'Robotics <safe>',description:'Public description',date:'2032-01-01T12:00:00Z',location:'Campus',capacity:5,registration_count:0,reason:'Shared topic <img src=x>'};
 const response=()=>({fallback:true,history:{status,pastRegistrations:1},recommendations:['history','interests','upcoming','ai'].map((match_source,index)=>({...sample,id:index+1,match_source}))});
 const fetch=async(url,options={})=>{
  let data={};
  if(url==='/auth/me')data={user:signed?{id:7,name:'Student'}:null};
  else if(url==='/auth/university')data={verified:true,email:'student@tu-sofia.bg'};
  else if(url==='/auth/logout')signed=false;
  else if(url==='/api/events')data=[];
  else if(url==='/api/recommendations'){
   payload=JSON.parse(options.body);
   if(pending)await new Promise(resolve=>{finish=resolve;});
   data=response();
  }
  return{ok:true,json:async()=>data};
 };
 const context=vm.createContext({document:{getElementById:id=>by(id),createElement:()=>new Element()},window:{location:{search:'',href:''}},navigator:{clipboard:{}},fetch,TextEncoder,URLSearchParams,Intl});
 const file=fileURLToPath(new URL('./app.js',import.meta.url));
 await new vm.Script('(async()=>{'+readFileSync(file,'utf8')+'\n})()',{filename:file}).runInContext(context);
 const fire=async(id,type='click')=>by(id).listeners.get(type)({preventDefault(){}});
 assert.equal(by('useRegistrationHistory').disabled,false);assert.equal(by('useRegistrationHistory').checked,false);
 assert.match(by('historyHelp').textContent,/not sent to Gemini/);
 by('recommendationInterests').value='Robotics';by('useRegistrationHistory').checked=true;
 await fire('recommendationForm','submit');assert.deepEqual(payload,{userContext:{interests:['Robotics'],useHistory:true}});
 assert.match(by('recommendationsResult').textContent,/local personalization/);assert.match(by('recommendationsResult').textContent,/Past registration match:/);
 assert.match(by('recommendationsResult').textContent,/Interest match:/);assert.match(by('recommendationsResult').textContent,/Shared topic <img src=x>/);assert.equal(by('recommendationsResult').innerHTML,'');
 for(const [value,text] of [['empty',/No past event registrations/],['unavailable',/could not be loaded/],['no_matches',/No matches from your past/],['no_candidates',/No upcoming events/],['unknown',/Suggestions use your interests/]]){
  status=value;await fire('recommendationForm','submit');assert.match(by('recommendationsResult').textContent,text);
 }
 pending=true;status='applied';const request=fire('recommendationForm','submit');
 by('useRegistrationHistory').checked=false;await fire('useRegistrationHistory','change');assert.match(by('recommendationsResult').textContent,/Choose/);
 finish();await request;assert.match(by('recommendationsResult').textContent,/Choose/,'Stale personal results must not reappear');
 pending=false;await fire('recommendationForm','submit');assert.deepEqual(payload,{userContext:{interests:['Robotics']}});
 by('useRegistrationHistory').checked=true;await fire('logoutBtn');assert.equal(by('useRegistrationHistory').checked,false);assert.equal(by('useRegistrationHistory').disabled,true);assert.match(by('historyHelp').textContent,/Sign in/);
 assert.match(by('recommendationsResult').textContent,/Choose/);
});
