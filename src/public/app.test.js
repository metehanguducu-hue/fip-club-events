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

test('[AC-40] [AC-41] Dashboard searches on the server and renders private paginated rosters safely with loading, empty, retry and close states', async () => {
 const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
 for(const id of ['eventSearch','eventStatus','eventView']) assert.match(html,new RegExp('label for="'+id+'"'));
 const elements=new Map([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],new Element()]));const by=id=>elements.get(id);
 const own={id:1,title:'My <robotics> workshop',description:'',date:'2035-01-01T12:00:00Z',capacity:100,registration_count:53,organizer_id:7};
 const past={...own,id:2,date:'2000-01-01T00:00:00Z'},cancelled={...own,id:3,cancelled_at:'cancelled'},other={...own,id:4,organizer_id:8};
 let user={id:7,name:'Owner'},rosterMode='full',lastUrl,failEvents=false,blockRoster=false,resolveRoster;
 const calls=[];
 const fetch=async(url,options={})=>{
  calls.push(url);let data={},ok=true;
  if(url==='/auth/me')data={user};
  else if(url==='/auth/university')data={verified:true,email:'student@tu-sofia.bg'};
  else if(url==='/auth/logout')user=null;
  else if(url.startsWith('/api/events/')){
   if(blockRoster)await new Promise(resolve=>{resolveRoster=resolve;});
   const offset=Number(new URLSearchParams(url.split('?')[1]).get('offset'));
   if(rosterMode==='error'){ok=false;data={error:'Could not load attendees'};}
   else data={total:rosterMode==='empty'?0:53,offset,limit:50,hasMore:offset===0,attendees:rosterMode==='empty'?[]:[{name:'<img src=x onerror=alert(1)>',registeredAt:offset?'':'2029-12-01T12:00:00Z'}]};
  }else if(url.startsWith('/api/events')){
   lastUrl=url;
   if(failEvents){ok=false;data={error:'Search failed'};}
   else data=url.includes('q=missing')?[]:[own,past,cancelled,other];
  }
  return{ok,json:async()=>data};
 };
 const context=vm.createContext({document:{getElementById:id=>by(id),createElement:()=>new Element()},window:{location:{search:'',href:''}},navigator:{clipboard:{}},fetch,TextEncoder,URLSearchParams,Intl});
 const file=fileURLToPath(new URL('./app.js',import.meta.url));
 await new vm.Script('(async()=>{'+readFileSync(file,'utf8')+'\n})()',{filename:file}).runInContext(context);
 const fire=async(id,type='click',extra={})=>by(id).listeners.get(type)({preventDefault(){},...extra});
 const roster=async id=>{
  const action={disabled:false,dataset:{eventId:String(id),action:'view-attendees'},closest:()=>({})};
  await fire('eventsContainer','click',{target:{closest:selector=>selector==='[data-action]'?action:null}});
 };
 for(const id of [1,2,3])assert.match(by('eventsContainer').innerHTML,new RegExp('id="attendee-button-'+id+'"'));
 assert.doesNotMatch(by('eventsContainer').innerHTML,/id="attendee-button-4"/);
 assert.equal(by('eventView').disabled,false);
 by('eventSearch').value='C++ & AI';by('eventStatus').value='available';by('eventView').value='organized';
 await fire('eventFilters','submit');assert.equal(lastUrl,'/api/events?q=C%2B%2B+%26+AI&status=available&view=organized');
 assert.match(by('eventResultsStatus').textContent,/4 events/);assert.equal(by('applyEventFilters').disabled,false);
 await roster(1);assert.equal(by('attendeesPanel').hidden,false);assert.equal(by('attendeesPanel').focused,true);
 assert.match(by('attendeesHeading').textContent,/My <robotics>/);assert.match(by('attendeesList').textContent,/<img src=x/);assert.equal(by('attendeesList').innerHTML,'');
 assert.match(by('attendeesStatus').textContent,/Showing 1-1 of 53/);assert.equal(by('nextAttendees').disabled,false);
 await fire('nextAttendees');assert.match(calls.at(-1),/offset=50/);assert.equal(by('previousAttendees').disabled,false);assert.equal(by('nextAttendees').disabled,true);
 assert.match(by('attendeesList').textContent,/Registration time unavailable/);
 await fire('previousAttendees');assert.match(calls.at(-1),/offset=0/);
 rosterMode='empty';await fire('refreshAttendees');assert.match(by('attendeesStatus').textContent,/No registrations yet/);
 rosterMode='error';await fire('refreshAttendees');assert.match(by('attendeesStatus').textContent,/Could not load attendees/);assert.equal(by('refreshAttendees').disabled,false);
 await fire('closeAttendees');assert.equal(by('attendeesPanel').hidden,true);assert.equal(by('eventsTitle').focused,true);assert.equal(by('attendeesList').textContent,'');
 await roster(4);assert.equal(by('attendeesPanel').hidden,true,'Another organizer cannot open a roster through delegated UI actions');
 by('eventSearch').value='missing';await fire('eventFilters','submit');assert.match(by('eventsContainer').textContent,/No events match/);assert.match(by('eventResultsStatus').textContent,/0 events/);
 await fire('clearEventFilters');assert.equal(lastUrl,'/api/events');assert.equal(by('eventSearch').focused,true);
 failEvents=true;await fire('eventFilters','submit');assert.match(by('eventResultsStatus').textContent,/Search failed/);assert.equal(by('applyEventFilters').disabled,false);
 failEvents=false;await fire('clearEventFilters');
 rosterMode='full';blockRoster=true;const pending=roster(1);assert.match(by('attendeesStatus').textContent,/Loading/);
 await fire('closeAttendees');resolveRoster();await pending;assert.equal(by('attendeesPanel').hidden,true);assert.equal(by('attendeesList').textContent,'');
 blockRoster=false;await roster(1);await fire('logoutBtn');assert.equal(by('attendeesPanel').hidden,true);assert.equal(by('attendeesList').textContent,'');assert.equal(by('eventView').disabled,true);assert.equal(by('eventView').value,'all');
 assert.doesNotMatch(by('eventsContainer').innerHTML,/data-action="view-attendees"/);
});

test('[AC-40] [AC-41] Late filter/roster responses cannot replace a newer search or disclose a previous account roster',async()=>{
 const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
 const elements=new Map([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],new Element()]));const by=id=>elements.get(id);
 let user={id:7,name:'Owner'},releaseSearch,releaseRoster;
 const sample={id:1,title:'Initial',date:'2035-01-01T00:00:00Z',capacity:5,registration_count:1,organizer_id:7};
 const fetch=async(url)=>{
  let data={};
  if(url==='/auth/me')data={user};
  else if(url==='/auth/university')data={verified:true,email:'student@tu-sofia.bg'};
  else if(url==='/auth/logout')user=null;
  else if(url.startsWith('/api/events/')){await new Promise(resolve=>{releaseRoster=resolve;});data={total:1,offset:0,hasMore:false,attendees:[{name:'PRIVATE previous roster'}]};}
  else if(url.startsWith('/api/events')){
   if(url.includes('q=old'))await new Promise(resolve=>{releaseSearch=resolve;});
   data=[{...sample,title:url.includes('q=new')?'New result':url.includes('q=old')?'Old result':'Initial'}];
  }
  return{ok:true,json:async()=>data};
 };
 const context=vm.createContext({document:{getElementById:id=>by(id),createElement:()=>new Element()},window:{location:{search:'',href:''}},navigator:{clipboard:{}},fetch,TextEncoder,URLSearchParams,Intl});
 const file=fileURLToPath(new URL('./app.js',import.meta.url));
 await new vm.Script('(async()=>{'+readFileSync(file,'utf8')+'\n})()',{filename:file}).runInContext(context);
 const fire=(id,type='click',extra={})=>by(id).listeners.get(type)({preventDefault(){},...extra});
 by('eventSearch').value='old';const old=fire('eventFilters','submit');by('eventSearch').value='new';await fire('eventFilters','submit');releaseSearch();await old;
 assert.match(by('eventsContainer').innerHTML,/New result/);assert.doesNotMatch(by('eventsContainer').innerHTML,/Old result/);
 const action={disabled:false,dataset:{eventId:'1',action:'view-attendees'},closest:()=>({})};
 const roster=fire('eventsContainer','click',{target:{closest:()=>action}});
 await fire('logoutBtn');releaseRoster();await roster;assert.equal(by('attendeesPanel').hidden,true);assert.doesNotMatch(by('attendeesList').textContent,/PRIVATE/);
});

test('[AC-40] Recommendation links clear filters when needed so the selected campus event can receive focus',async()=>{
 const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
 const elements=new Map([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],new Element()]));const by=id=>elements.get(id);
 const card=new Element();let visible=false,loaded=0;
 const fetch=async url=>({ok:true,json:async()=>url==='/auth/me'?{user:null}:url.startsWith('/api/events')?(loaded++,loaded>1?visible=true:null,[]):{}});
 const context=vm.createContext({document:{getElementById:id=>id==='event-99'?(visible?card:null):by(id),createElement:()=>new Element()},window:{location:{search:'',href:''}},navigator:{clipboard:{}},fetch,TextEncoder,URLSearchParams,Intl});
 const file=fileURLToPath(new URL('./app.js',import.meta.url));await new vm.Script('(async()=>{'+readFileSync(file,'utf8')+'\n})()',{filename:file}).runInContext(context);
 const handler=by('recommendationsResult').listeners.get('click');let prevented=0;
 by('eventSearch').value='unrelated';by('eventStatus').value='past';
 const link={getAttribute:()=> '#event-99'};
 await handler({preventDefault(){prevented++;},target:{closest:()=>link}});
 assert.equal(by('eventSearch').value,'');assert.equal(by('eventStatus').value,'all');assert.equal(card.focused,true);assert.equal(prevented,1);
 await handler({preventDefault(){prevented++;},target:{closest:()=>link}});assert.equal(loaded,2);
 await handler({target:{closest:()=>null}});
});

async function clubDashboard(fetch) {
 const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
 for(const id of ['clubName','clubDescription','eventClub','announcementMessage'])assert.match(html,new RegExp('label for="'+id+'"'));
 const elements=new Map([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],new Element()]));const by=id=>elements.get(id);
 const context=vm.createContext({document:{getElementById:id=>by(id),createElement:()=>new Element()},window:{location:{search:'',href:''}},navigator:{clipboard:{}},fetch,TextEncoder,URLSearchParams,Intl});
 const file=fileURLToPath(new URL('./app.js',import.meta.url));await new vm.Script('(async()=>{'+readFileSync(file,'utf8')+'\n})()',{filename:file}).runInContext(context);
 const fire=(id,type='click',extra={})=>by(id).listeners.get(type)({preventDefault(){},...extra});
 const clubAction=(action,id=3,card={})=>fire('clubsContainer','click',{target:{closest:()=>({disabled:false,dataset:{clubId:String(id),clubAction:action},closest:()=>card})}});
 const eventAction=(action,id=1)=>fire('eventsContainer','click',{target:{closest:selector=>selector==='[data-action]'?{disabled:false,dataset:{eventId:String(id),action},closest:()=>({})}:null}});
 return {by,fire,clubAction,eventAction};
}
test('[AC-42] [AC-43] [AC-44] Actual owner dashboard creates a club, links an event and safely publishes/reads paginated in-app announcements',async()=>{
 let clubs=[],failCreate=true,failPublish=false,lastBody,feedMode='full',blockPublish=false,finishPublish;
 const event={id:1,title:'Robotics <event>',description:'Public',date:'2035-01-01T12:00:00Z',location:'Campus',capacity:50,registration_count:0,organizer_id:7,club_id:null};
 const fetch=async(url,options={})=>{
  let data={},ok=true;const body=options.body?JSON.parse(options.body):{};
  if(url==='/auth/me')data={user:{id:7,name:'Owner'}};
  else if(url==='/auth/university')data={verified:true,email:'owner@tu-sofia.bg'};
  else if(url==='/api/clubs'&&options.method==='POST'){
   lastBody=body;if(failCreate){ok=false;data={error:'A club with this name already exists'};}
   else{clubs=[{id:3,name:body.name,description:body.description,member_count:1,is_owner:true,is_member:true}];data={club:clubs[0]};}
  }else if(url==='/api/clubs')data=clubs;
  else if(url==='/api/events/1'&&options.method==='PATCH'){lastBody=body;Object.assign(event,body,{club_id:body.clubId});data={event};}
  else if(url==='/api/events')data=[event];
  else if(url==='/api/clubs/3/announcements'&&options.method==='POST'){
   lastBody=body;if(blockPublish)await new Promise(resolve=>{finishPublish=resolve;});
   ok=!failPublish;data=ok?{success:true,announcementId:1}:{error:'Only an upcoming event can be announced'};
  }else if(url.startsWith('/api/clubs/3/announcements?')){
   const offset=Number(new URLSearchParams(url.split('?')[1]).get('offset'));
   if(feedMode==='error'){ok=false;data={error:'Join this club to read its announcements'};}
   else data={total:feedMode==='empty'?0:23,offset,limit:20,hasMore:offset===0,announcements:feedMode==='empty'?[]:[
    {id:1,message:'Private <img src=x> message',eventId:1,eventTitle:event.title,eventDate:event.date,eventLocation:'Campus',publishedAt:'2029-12-01T12:00:00Z',eventCancelledAt:null,currentClubId:3},
    {id:2,message:'Cancelled',eventId:1,eventTitle:'Cancelled event',eventDate:event.date,eventLocation:null,eventCancelledAt:'cancelled',currentClubId:3},
    {id:3,message:'Moved',eventId:1,eventTitle:'Moved event',eventDate:event.date,currentClubId:null},
    {id:4,message:'Past',eventId:1,eventTitle:'Past event',eventDate:'2000-01-01T00:00:00Z',currentClubId:3}
   ]};
  }
  return{ok,json:async()=>data};
 };
 const {by,fire,clubAction,eventAction}=await clubDashboard(fetch);
 assert.equal(by('createClubPanel').hidden,false);assert.equal(by('eventClub').disabled,true);assert.match(by('clubsStatus').textContent,/No clubs yet/);
 by('clubName').value='Robotics <club>';by('clubDescription').value='Public <script> text';await fire('createClubForm','submit');assert.match(by('createClubMessage').textContent,/already exists/);assert.equal(by('createClubSubmit').disabled,false);
 failCreate=false;await fire('createClubForm','submit');assert.deepEqual(lastBody,{name:'Robotics <club>',description:'Public <script> text'});assert.match(by('createClubMessage').textContent,/first member/);
 assert.match(by('clubsContainer').innerHTML,/Robotics &lt;club&gt;/);assert.doesNotMatch(by('clubsContainer').innerHTML,/<script>/);assert.doesNotMatch(by('clubsContainer').innerHTML,/data-club-action="ask-leave"/);
 assert.equal(by('eventClub').disabled,false);assert.equal(by('clubName').value,'');
 await eventAction('edit');by('eventClub').value='3';await fire('createEventForm','submit');assert.equal(lastBody.clubId,3);assert.equal(event.club_id,3);assert.match(by('eventsContainer').innerHTML,/Announce to club/);
 await eventAction('announce-event');assert.equal(by('announcementPanel').hidden,false);assert.equal(by('announcementMessage').focused,true);await fire('cancelAnnouncement');assert.equal(by('announcementPanel').hidden,true);
 await eventAction('announce-event');by('announcementMessage').value='  Private <img src=x> message  ';failPublish=true;await fire('announcementForm','submit');assert.match(by('announcementStatus').textContent,/upcoming event/);assert.equal(by('publishAnnouncement').disabled,false);
 failPublish=false;await fire('announcementForm','submit');assert.deepEqual(lastBody,{eventId:1,message:'Private <img src=x> message'});assert.equal(by('announcementPanel').hidden,true);assert.match(by('notification').textContent,/member feed/);
 assert.equal(by('clubFeedPanel').hidden,false);assert.match(by('clubFeedItems').textContent,/Private <img src=x>/);assert.equal(by('clubFeedItems').innerHTML,'');assert.match(by('clubFeedItems').textContent,/Event cancelled/);assert.match(by('clubFeedItems').textContent,/no longer linked/);assert.match(by('clubFeedItems').textContent,/has started/);
 await fire('nextClubFeed');assert.equal(by('previousClubFeed').disabled,false);assert.equal(by('nextClubFeed').disabled,true);await fire('previousClubFeed');
 feedMode='empty';await fire('refreshClubFeed');assert.match(by('clubFeedStatus').textContent,/No event announcements/);
 feedMode='error';await fire('refreshClubFeed');assert.match(by('clubFeedStatus').textContent,/Join this club/);assert.equal(by('refreshClubFeed').disabled,false);
 feedMode='full';await clubAction('feed');await fire('closeClubFeed');assert.equal(by('clubFeedPanel').hidden,true);assert.equal(by('clubsHeading').focused,true);assert.equal(by('clubFeedItems').textContent,'');
 blockPublish=true;await eventAction('announce-event');by('announcementMessage').value='Late publication';const pending=fire('announcementForm','submit');await fire('cancelAnnouncement');finishPublish();await pending;assert.equal(by('announcementPanel').hidden,true);assert.equal(by('clubFeedPanel').hidden,true);
});
test('[AC-42] [AC-44] Member dashboard confirms leaving, preserves registrations, gates joins and clears delayed private feed on close/logout',async()=>{
 let signed=true,verified=false,isMember=true,failJoin=false,failClubs=false,pendingFeed=false,finishFeed;
 let membershipCalls=0;const event={id:1,title:'Existing registration',date:'2035-01-01T00:00:00Z',capacity:5,registration_count:1,is_registered:true,organizer_id:7};
 const fetch=async(url,options={})=>{
  let data={},ok=true;
  if(url==='/auth/me')data={user:signed?{id:8,name:'Member'}:null};
  else if(url==='/auth/university')data={verified,email:verified?'member@tu-sofia.bg':null};
  else if(url==='/auth/university/confirm'){verified=true;data={verified:true};}
  else if(url==='/auth/logout')signed=false;
  else if(url==='/api/clubs'){ok=!failClubs;data=ok?[{id:3,name:'Robotics',description:'Public',is_owner:false,is_member:signed&&isMember,member_count:2}]:{error:'Unavailable'};}
  else if(url==='/api/events')data=[event];
  else if(url==='/api/clubs/3/membership'){
   membershipCalls++;if(failJoin){ok=false;data={error:'Membership failed'};}
   else{isMember=options.method==='POST';data={success:true};}
  }else if(url.startsWith('/api/clubs/3/announcements')){
   if(pendingFeed)await new Promise(resolve=>{finishFeed=resolve;});
   data={total:1,offset:0,hasMore:false,announcements:[{eventTitle:'Public',message:'PRIVATE member announcement',eventDate:event.date,eventId:1,currentClubId:3}]};
  }
  return{ok,json:async()=>data};
 };
 const {by,fire,clubAction}=await clubDashboard(fetch);
 assert.equal(by('createClubPanel').hidden,true);assert.match(by('clubsContainer').innerHTML,/Leave club/);
 const confirm=new Element(),keep=new Element(),ask=new Element();const card={querySelector:selector=>selector==='.club-leave-confirm'?confirm:selector.includes('ask-leave')?ask:keep};
 await clubAction('ask-leave',3,card);assert.equal(confirm.hidden,false);assert.equal(keep.focused,true);await clubAction('keep',3,card);assert.equal(confirm.hidden,true);assert.equal(ask.focused,true);
 await clubAction('feed');assert.match(by('clubFeedItems').textContent,/PRIVATE/);
 await clubAction('leave',3,card);assert.equal(membershipCalls,1);assert.equal(by('clubFeedPanel').hidden,true);assert.equal(by('clubFeedItems').textContent,'');assert.match(by('notification').textContent,/registrations were kept/);assert.equal(event.is_registered,true);
 await clubAction('join');assert.equal(by('universityEmail').focused,true);assert.equal(membershipCalls,1);
 by('universityCode').value='12345678';await fire('universityCodeForm','submit');assert.equal(by('createClubPanel').hidden,false);
 failJoin=true;await clubAction('join');assert.match(by('notification').textContent,/Membership failed/);failJoin=false;await clubAction('join');assert.equal(isMember,true);
 pendingFeed=true;const first=clubAction('feed');await fire('closeClubFeed');finishFeed();await first;assert.equal(by('clubFeedPanel').hidden,true);assert.equal(by('clubFeedItems').textContent,'');
 const second=clubAction('feed');await fire('logoutBtn');finishFeed();await second;assert.equal(by('clubFeedPanel').hidden,true);assert.equal(by('clubFeedItems').textContent,'');assert.equal(by('createClubPanel').hidden,true);
 const before=membershipCalls;await clubAction('join');assert.equal(membershipCalls,before);assert.equal(by('email').focused,true);
 failClubs=true;await fire('refreshClubs');assert.match(by('clubsStatus').textContent,/Could not load clubs/);failClubs=false;await fire('refreshClubs');assert.match(by('clubsStatus').textContent,/1 club/);
});
test('[AC-42] A late signed-in club-directory response cannot restore the previous account membership controls after logout',async()=>{
 let signed=true,blockNext=false,finish;
 const fetch=async url=>{
  let data={};if(url==='/auth/me')data={user:{id:8,name:'Member'}};
  else if(url==='/auth/university')data={verified:true,email:'member@tu-sofia.bg'};
  else if(url==='/auth/logout')signed=false;
  else if(url==='/api/events')data=[];
  else if(url==='/api/clubs'){
   const member=signed;if(blockNext){blockNext=false;await new Promise(resolve=>{finish=resolve;});}
   data=[{id:3,name:'Robotics',description:'Public',is_owner:false,is_member:member,member_count:2}];
  }return{ok:true,json:async()=>data};
 };
 const {by,fire}=await clubDashboard(fetch);blockNext=true;const refresh=fire('refreshClubs');await fire('logoutBtn');finish();await refresh;
 assert.doesNotMatch(by('clubsContainer').innerHTML,/Read announcements|Leave club/);assert.match(by('clubsContainer').innerHTML,/Sign in to join/);
});

async function attendanceDashboard() {
 const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
 class AttendanceElement extends Element {
  constructor(tag=''){super();this.tag=tag;}
  querySelectorAll(tag){const result=[];function visit(el){for(const child of el.children){if(child.tag===tag)result.push(child);visit(child);}}visit(this);return result;}
 }
 const elements=new Map([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],new AttendanceElement()]));
 const by=id=>elements.get(id);
 const state={user:{id:7,name:'Owner'},checkedInAt:null,mode:'normal',offset:0,canMark:true,reason:null,failWrite:false,blockRead:false,blockWrite:false,calls:[]};
 const events=[{id:1,title:'Event <safe>',date:'2000-01-01T00:00:00Z',capacity:60,registration_count:53,organizer_id:7},{id:2,title:'Other event',date:'2000-01-01T00:00:00Z',capacity:5,registration_count:0,organizer_id:8}];
 const fetch=async(url,options={})=>{
  state.calls.push({url,...options});let data={},ok=true;
  if(url==='/auth/me')data={user:state.user};
  else if(url==='/auth/university')data={verified:true};
  else if(url==='/api/clubs')data=[];
  else if(url.startsWith('/api/events/1/attendance/')){
   const body=JSON.parse(options.body);assert.deepEqual(Object.keys(body),['attended']);assert.equal(options.method,'PUT');
   if(state.blockWrite)await new Promise(resolve=>{state.releaseWrite=resolve;});
   if(state.failWrite){ok=false;data={error:'Could not save attendance'};}
   else{state.checkedInAt=body.attended?'2030-01-01T12:00:00Z':null;data={success:true};}
  }else if(url.startsWith('/api/events/1/attendance?')){
   if(state.blockRead)await new Promise(resolve=>{state.releaseRead=resolve;});
   const offset=Number(new URLSearchParams(url.split('?')[1]).get('offset'));
   state.offset=offset;
   if(state.mode==='error'){ok=false;data={error:'Could not load attendance'};}
   else if(state.mode==='invalid')data={registrations:null};
   else data={total:state.mode==='empty'?0:53,checkedIn:state.checkedInAt?1:0,offset,limit:50,hasMore:offset===0,canMark:state.canMark,reason:state.reason,
    registrations:state.mode==='empty'||state.mode==='page-empty'?[]:[{registrationId:91,name:'<img src=x onerror=alert(1)>',registeredAt:offset?null:'2029-01-01T00:00:00Z',checkedInAt:state.checkedInAt}]};
  }else if(url.startsWith('/api/events'))data=events;
  else if(url==='/auth/logout')state.user=null;
  return{ok,json:async()=>data};
 };
 const context=vm.createContext({document:{getElementById:id=>{if(!id.startsWith('attendance-button-'))assert.ok(elements.has(id),id);return by(id);},createElement:tag=>new AttendanceElement(tag)},window:{location:{search:'',href:''}},navigator:{clipboard:{}},fetch,TextEncoder,URLSearchParams,Intl});
 const file=fileURLToPath(new URL('./app.js',import.meta.url));
 await new vm.Script('(async()=>{'+readFileSync(file,'utf8')+'\n})()',{filename:file,lineOffset:0}).runInContext(context);
 const fire=async(id,type='click',extra={})=>by(id).listeners.get(type)({preventDefault(){},...extra});
 const open=async(id=1)=>{const button={disabled:false,dataset:{eventId:String(id),action:'view-attendance'},closest:()=>({})};await fire('eventsContainer','click',{target:{closest:()=>button}});};
 const rowButton=()=>by('attendanceList').children[0].children[3];
 const clickRow=async(button=rowButton())=>button.listeners.get('click')();
 return{by,state,fire,open,rowButton,clickRow};
}

test('[AC-46] [AC-47] Actual dashboard renders safe check-ins, corrects marks, paginates and requires refresh after a failed save',async()=>{
 const {by,state,fire,open,rowButton,clickRow}=await attendanceDashboard();
 assert.match(by('eventsContainer').innerHTML,/id="attendance-button-1"/);assert.doesNotMatch(by('eventsContainer').innerHTML,/id="attendance-button-2"/);
 await open(2);assert.equal(by('attendancePanel').hidden,true);
 await open();assert.equal(by('attendancePanel').hidden,false);assert.equal(by('attendancePanel').focused,true);assert.match(by('attendanceHeading').textContent,/Event <safe>/);
 assert.match(by('attendanceList').textContent,/<img src=x/);assert.equal(by('attendanceList').innerHTML,'');assert.match(by('attendanceList').textContent,/Not recorded/);assert.equal(rowButton().textContent,'Mark attended');assert.match(rowButton().getAttribute('aria-label'),/<img src=x/);
 await clickRow();assert.equal(JSON.parse(state.calls.find(c=>c.method==='PUT').body).attended,true);assert.match(by('attendanceSummary').textContent,/1 checked in/);assert.equal(rowButton().textContent,'Undo check-in');
 await clickRow();assert.equal(state.checkedInAt,null);assert.equal(rowButton().textContent,'Mark attended');
 await fire('nextAttendance');assert.equal(state.offset,50);assert.equal(by('previousAttendance').disabled,false);assert.equal(by('nextAttendance').disabled,true);assert.match(by('attendanceList').textContent,/Registration time unavailable/);
 await fire('previousAttendance');assert.equal(state.offset,0);
 state.canMark=false;state.reason='Attendance opens at the event start time.';await fire('refreshAttendance');assert.equal(rowButton().disabled,true);assert.match(by('attendanceSummary').textContent,/opens/);
 const count=state.calls.length;await clickRow();assert.equal(state.calls.length,count);
 state.canMark=true;state.reason=null;await fire('refreshAttendance');state.failWrite=true;await clickRow();assert.match(by('attendanceStatus').textContent,/Refresh attendance/);assert.equal(by('attendanceList').textContent,'');assert.equal(by('refreshAttendance').disabled,false);
 state.failWrite=false;await fire('refreshAttendance');await clickRow();assert.match(by('attendanceSummary').textContent,/1 checked in/);
 for(const [mode,pattern] of [['empty',/No registrations yet/],['page-empty',/No registrations on this page/],['error',/Could not load attendance/],['invalid',/Unexpected attendance list/]]){state.mode=mode;await fire('refreshAttendance');assert.match(by('attendanceStatus').textContent,pattern);assert.equal(by('refreshAttendance').disabled,false);}
 state.mode='normal';await fire('refreshAttendance');await fire('closeAttendance');assert.equal(by('attendancePanel').hidden,true);assert.equal(by('attendanceList').textContent,'');assert.equal(by('eventsTitle').focused,true);
});

test('[AC-46] [AC-47] Close, search reload and logout discard late attendance reads/writes and old row actions; double submission is prevented',async()=>{
 const {by,state,fire,open,rowButton,clickRow}=await attendanceDashboard();
 state.blockRead=true;const read=open();assert.match(by('attendanceStatus').textContent,/Loading/);await fire('closeAttendance');state.releaseRead();await read;assert.equal(by('attendancePanel').hidden,true);assert.equal(by('attendanceList').textContent,'');
 state.blockRead=false;await open();const oldButton=rowButton();state.blockWrite=true;const write=clickRow();assert.match(by('attendanceStatus').textContent,/Saving/);assert.equal(by('refreshAttendance').disabled,true);
 const writes=state.calls.filter(c=>c.method==='PUT').length;await clickRow(oldButton);assert.equal(state.calls.filter(c=>c.method==='PUT').length,writes);
 await fire('closeAttendance');state.releaseWrite();await write;assert.equal(by('attendancePanel').hidden,true);assert.equal(by('attendanceList').textContent,'');await clickRow(oldButton);assert.equal(state.calls.filter(c=>c.method==='PUT').length,writes);
 state.blockWrite=false;await open();await fire('eventFilters','submit');assert.equal(by('attendancePanel').hidden,true);
 state.blockRead=true;const late=open();await fire('logoutBtn');state.releaseRead();await late;assert.equal(by('attendancePanel').hidden,true);assert.equal(by('attendanceList').textContent,'');assert.doesNotMatch(by('eventsContainer').innerHTML,/data-action="view-attendance"/);
});
