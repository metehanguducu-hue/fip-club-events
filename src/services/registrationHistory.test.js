import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createRecommendationService } from './recommendation.js';
import { createHistoryPersonalizer } from './registrationHistoryService.js';

const NOW = Date.parse('2030-01-01T12:00:00Z');
const key = process.env.GEMINI_API_KEY;
afterEach(() => { process.env.GEMINI_API_KEY = key; });
const event = (id, title = 'Public painting event', extra = {}) => ({ id, title, description: '',
  date: new Date(NOW + id * 86400000).toISOString(), location: 'Campus', capacity: 5,
  registration_count: 0, cancelled_at: null, ...extra });
const past = (id, title = 'PRIVATE Robotics registration', extra = {}) => event(id, title,
  { date: new Date(NOW - id * 86400000).toISOString(), ...extra });
const provider = run => ({ models: { generateContent: run } });
const reply = ids => ({ text: JSON.stringify({ recommendations: ids.map(eventId => ({ eventId, reason: 'Public AI reason.' })) }) });
function service(events, history, options = {}) {
  const prepareHistory = createHistoryPersonalizer({ findUser: id => id === 7 ? { id } : null,
    listHistory: () => history, ...options.history });
  return createRecommendationService({ listEvents: () => events, now: () => NOW, prepareHistory, ...options.service });
}

test('[AC-7] [AC-38] Local history changes real results while provider input remains byte-for-byte identical', async () => {
  const events=[event(1),event(2),event(3),event(4,'Robotics circuits laboratory')];
  const history=[past(10,'PRIVATE Robotics history student@example.com')];
  const recommend=service(events,history);const requests=[];
  const ai=provider(async input=>{requests.push(input.contents);return reply([3,2,1]);});
  const standard=await recommend({interests:[]},ai);
  const personalized=await recommend({interests:[],useHistory:true,history:[past(11,'Painting')],userId:999},ai,3000,7);
  assert.deepEqual(standard.recommendations.map(row=>row.id),[3,2,1]);
  assert.deepEqual(personalized.recommendations.map(row=>row.id),[4,3,2]);
  assert.equal(personalized.history.status,'applied');assert.equal(personalized.history.pastRegistrations,1);
  assert.equal(personalized.recommendations[0].match_source,'history');
  assert.equal(personalized.recommendations[1].match_source,'ai');
  assert.equal(requests[0],requests[1]);assert.doesNotMatch(requests[1],/PRIVATE|student@example|history|useHistory|userId/);
  assert.doesNotMatch(JSON.stringify(personalized),/PRIVATE|student@example/);
  assert.equal(Object.hasOwn(personalized.recommendations[0],'organizer_id'),false);
});
test('[AC-38] History is opt-in; disabled and anonymous interest-only calls never access private rows', async () => {
  const recommend=service([event(1)],[],{history:{listHistory:()=>assert.fail('History must not be read')}});
  const ai=provider(async()=>reply([1]));
  for(const context of [{},{useHistory:false},{interests:['Robotics'],history:['forged'],actorId:7}]){
    const result=await recommend(context,ai);assert.equal(Object.hasOwn(result,'history'),false);
  }
});
test('[AC-38] Invalid history options, untrusted actors and invalid clocks fail before contacting the provider', async () => {
  const ai=provider(async()=>assert.fail('Must fail before provider'));
  const recommend=service([event(1)],[]);
  for(const useHistory of ['true',null,1,[],{}])await assert.rejects(recommend({useHistory},ai,3000,7),{status:400});
  for(const actor of [undefined,null,0,-1,1.5,'7',{},999]){
    await assert.rejects(recommend({useHistory:true,userId:7,history:[past(1)]},ai,3000,actor),{status:401});
  }
  for(const now of [NaN,Infinity,-1,8640000000000001]){
    const invalid=service([event(1)],[],{service:{now:()=>now}});
    await assert.rejects(invalid({useHistory:true},ai,3000,7),{status:400});
  }
});
test('[AC-38] No candidates skips private history; missing or unavailable history has an honest status', async () => {
  const none=service([],[],{history:{listHistory:()=>assert.fail('No history read without candidates')}});
  assert.deepEqual(await none({useHistory:true},null,3000,7),{
    recommendations:[],fallback:false,history:{status:'no_candidates',pastRegistrations:0}
  });
  const ai=provider(async()=>reply([1]));
  const empty=await service([event(1)],[])({useHistory:true},ai,3000,7);
  assert.equal(empty.history.status,'empty');assert.equal(empty.recommendations[0].id,1);
  const unavailable=await service([event(1)],[],{history:{listHistory:()=>{throw new Error('PRIVATE database detail');}}})({useHistory:true},ai,3000,7);
  assert.equal(unavailable.history.status,'unavailable');assert.doesNotMatch(JSON.stringify(unavailable),/PRIVATE/);
});
test('[AC-38] Only the 20 most recent valid past registrations contribute; malformed/future/cancelled rows are excluded', async () => {
  const history=[
    ...Array.from({length:22},(_,i)=>past(i+1,'Robotics workshop')),
    past(30,'Culinary history',{date:new Date(NOW).toISOString()}),
    past(31,'Culinary history',{date:new Date(NOW+1).toISOString()}),
    past(32,'Culinary history',{date:'invalid'}),past(33,'Culinary history',{cancelled_at:'cancelled'}),
    past(0,'Culinary history'),past(-1,'Culinary history'),{...past(40,'Culinary history'),id:'x'},
    past(34,'Culinary history',{date:past(35).date}),past(35,'Culinary history')
  ];
  let parameters;
  const recommend=service([event(1,'Culinary cooking'),event(2,'Robotics circuits')],history,{history:{listHistory:(...args)=>{parameters=args;return history;}}});
  const result=await recommend({useHistory:true},provider(async()=>reply([1])),3000,7);
  assert.deepEqual(parameters,[7,new Date(NOW).toISOString(),20]);
  assert.equal(result.history.pastRegistrations,20);assert.equal(result.recommendations[0].id,2);
  // Equal historical dates exercise deterministic ID ordering without unbounded reads.
  const tied=service([event(1,'Robotics')],[past(3),past(2,'Robotics',{date:past(3).date})]);
  assert.equal((await tied({useHistory:true},provider(async()=>reply([1])),3000,7)).history.status,'applied');
});
test('[AC-38] Generic words and empty/non-text fields do not falsely establish a historical match', async () => {
  const ai=provider(async()=>reply([2,1]));
  for(const history of [[past(1,'Workshop',{description:null})],[past(1,null,{description:123})],[past(1,'The campus event')]]){
    const result=await service([event(1,null,{description:null}),event(2,'Campus workshop')],history)({useHistory:true},ai,3000,7);
    assert.equal(result.history.status,'no_matches');assert.deepEqual(result.recommendations.map(row=>row.id),[2,1]);
  }
});
test('[AC-38] Explicit interests keep priority; no selected history match preserves the original AI order', async () => {
  const events=[event(1,'Ceramics art'),event(2,'Ceramics painting'),event(3,'Ceramics design'),event(4,'Robotics')];
  const result=await service(events,[past(1)])({interests:['Ceramics'],useHistory:true},provider(async()=>reply([3,2,1])),3000,7);
  assert.equal(result.history.status,'no_matches');assert.deepEqual(result.recommendations.map(row=>row.id),[3,2,1]);
});
test('[AC-38] Missing key/provider failure still uses local history and labels local choices honestly', async () => {
  process.env.GEMINI_API_KEY='';
  const events=[event(1,'Gardening'),event(2,'Painting'),event(3,'Writing'),event(4,'Robotics'),event(5,'Music')];
  const result=await service(events,[past(1)])({interests:['Music'],useHistory:true},null,3000,7);
  assert.equal(result.fallback,true);assert.equal(result.history.status,'applied');
  assert.deepEqual(result.recommendations.map(row=>row.id),[5,4,1]);
  assert.deepEqual(result.recommendations.map(row=>row.match_source),['interests','history','upcoming']);
  const failed=await service(events,[past(1)])({useHistory:true},provider(async()=>{throw new Error('Private provider detail');}),3000,7);
  assert.equal(failed.fallback,true);assert.equal(failed.recommendations[0].id,4);
});
test('[AC-38] Matching can fill local choices without mislabelling them as AI; equal scores use dates then IDs', async () => {
  const events=[event(1,'Robotics'),event(2,'Gardening'),event(3,'Painting'),event(5,'Robotics',{date:event(4).date}),event(4,'Robotics')];
  const result=await service(events,[past(1)])({useHistory:true},provider(async()=>reply([1])),3000,7);
  assert.deepEqual(result.recommendations.map(row=>row.id),[1,4,5]);
  const filled=await service(events.slice(0,3),[past(1)])({useHistory:true},provider(async()=>reply([1])),3000,7);
  assert.deepEqual(filled.recommendations.map(row=>row.match_source),['history','upcoming','upcoming']);
});
test('[AC-38] History cannot introduce an event outside the original 30 candidates', async () => {
  const events=Array.from({length:31},(_,i)=>event(i+1,i===30?'Robotics':'Painting'));
  const result=await service(events,[past(1)])({useHistory:true},provider(async()=>reply([1,2,3])),3000,7);
  assert.equal(result.history.status,'no_matches');assert.equal(result.recommendations.some(row=>row.id===31),false);
});
test('[AC-38] Local history uses freshly read event details and excludes newly closed or invented events', async () => {
  let events=[event(1,'Painting'),event(2,'Robotics'),event(3,'Robotics'),event(4,'Robotics')];
  const recommend=service(events,[past(1)],{service:{listEvents:()=>events}});
  const result=await recommend({useHistory:true},provider(async()=>{
    events=[{...events[0],title:'Updated painting'},{...events[1],cancelled_at:'cancelled'},
      {...events[2],registration_count:5},{...events[3],title:'Updated robotics'},event(5,'Robotics invented after request')];
    return reply([1,2,3]);
  }),3000,7);
  assert.deepEqual(result.recommendations.map(row=>row.id),[4,1]);assert.equal(result.recommendations[0].title,'Updated robotics');
  assert.equal(result.recommendations.some(row=>[2,3,5].includes(row.id)),false);
});
