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
  if(url==='/auth/me')data={user:current};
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
