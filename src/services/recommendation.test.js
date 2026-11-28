import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createRecommendationService } from './recommendation.js';

const originalKey = process.env.GEMINI_API_KEY;
afterEach(() => {
  if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY = originalKey;
});
const NOW = Date.parse('2030-01-01T12:00:00Z');
const event = (id, overrides = {}) => ({
  id, title: `Campus event ${id}`, description: 'A campus workshop', location: 'Lab 301',
  date: new Date(NOW + id * 86400000).toISOString(), capacity: 10,
  registration_count: 0, cancelled_at: null, organizer_id: 999, ...overrides
});
const answer = recommendations => ({ text: JSON.stringify({ recommendations }) });
const fake = run => ({ models: { generateContent: run } });
const make = (events, options = {}) => createRecommendationService({ listEvents: () => events, now: () => NOW, ...options });
const pick = (id, reason = 'Matches your coding interests.') => ({ eventId: id, reason });

test('[AC-7] [AC-27] JSON selections preserve model ranking and use authoritative event details', async () => {
  const events = [event(1), event(2), event(3)];
  let params;
  const result = await make(events)({ interests: [' AI ', 'Coding', 'AI'], email: 'private@example.com',
    userId: 123, history: ['private attendance'] }, fake(async input => {
    params = input;
    return answer([{ ...pick(3), title: 'Invented title', date: '1900-01-01', organizer_id: 111 }, pick(1)]);
  }));
  assert.equal(result.fallback, false);
  assert.deepEqual(result.recommendations.map(row => row.id), [3, 1]);
  assert.equal(result.recommendations[0].title, events[2].title);
  assert.equal(result.recommendations[0].date, events[2].date);
  assert.equal(Object.hasOwn(result.recommendations[0], 'organizer_id'), false);
  assert.equal(Object.hasOwn(result, 'raw'), false);
  assert.equal(params.model, 'gemini-3.5-flash-lite');
  assert.equal(params.config.responseMimeType, 'application/json');
  assert.ok(params.config.responseJsonSchema);
  const input = JSON.parse(params.contents);
  assert.deepEqual(input.interests, ['AI', 'Coding']);
  assert.equal(input.currentDate, new Date(NOW).toISOString());
  assert.deepEqual(input.events.map(row => row.eventId), [1, 2, 3]);
  assert.equal(params.contents.includes('private'), false);
  assert.equal(params.contents.includes('organizer_id'), false);
});

test('[AC-7] [AC-8] Candidate and fallback lists exclude past, started, invalid, full and cancelled events', async () => {
  const events = [event(8), event(3), event(1), event(2),
    event(4, { date: new Date(NOW - 1).toISOString() }), event(5, { date: new Date(NOW).toISOString() }),
    event(6, { registration_count: 10 }), event(7, { cancelled_at: new Date(NOW).toISOString() }),
    event(9, { date: 'invalid' })];
  delete process.env.GEMINI_API_KEY;
  const fallback = await make(events)({});
  assert.equal(fallback.fallback, true);
  assert.deepEqual(fallback.recommendations.map(row => row.id), [1, 2, 3]);
  let ids;
  await make(events)({}, fake(async params => {
    ids = JSON.parse(params.contents).events.map(row => row.eventId);
    return answer([pick(1)]);
  }));
  assert.deepEqual(ids, [1, 2, 3, 8]);
});

test('[AC-7] Unknown IDs, duplicate selections and malformed entries never appear', async () => {
  const events = [event(1), event(2)];
  for (const choices of [
    [pick(999), pick(2), pick(2)],
    [null, pick(2), { eventId: '1', reason: 'Bad ID' }],
    [{ eventId: 1, reason: ' '.repeat(5) }, { eventId: 1, reason: 'x'.repeat(241) }, pick(2)]
  ]) {
    const result = await make(events)({}, fake(async () => answer(choices)));
    assert.equal(result.fallback, false);
    assert.deepEqual(result.recommendations.map(row => row.id), [2]);
  }
});

test('[AC-7] Event details are refreshed and newly ineligible selections are removed after the model responds', async () => {
  for (const change of [{ cancelled_at: 'cancelled' }, { registration_count: 10 },
    { date: new Date(NOW).toISOString() }]) {
    let events = [event(1), event(2)];
    const recommend = make(events, { listEvents: () => events });
    const result = await recommend({}, fake(async () => {
      events = [{ ...events[0], ...change }, { ...events[1], title: 'Updated real title' }];
      return answer([pick(1), pick(2)]);
    }));
    assert.equal(result.fallback, false);
    assert.deepEqual(result.recommendations.map(row => row.id), [2]);
    assert.equal(result.recommendations[0].title, 'Updated real title');
  }
});

test('[AC-7] A newly created event not sent to the model cannot become an AI selection', async () => {
  let events = [event(1)];
  const result = await make(events, { listEvents: () => events })({}, fake(async () => {
    events.push(event(2));
    return answer([pick(2), pick(1)]);
  }));
  assert.deepEqual(result.recommendations.map(row => row.id), [1]);
});

test('[AC-8] [AC-30] Missing key returns deterministic upcoming events without constructing a provider', async () => {
  delete process.env.GEMINI_API_KEY;
  const result = await make([event(2), event(1)], { createClient: () => assert.fail('No provider without key') })();
  assert.equal(result.fallback, true);
  assert.deepEqual(result.recommendations.map(row => row.id), [1, 2]);
});

test('[AC-8] Invalid key/provider initialization errors fall back without exposing error messages', async () => {
  process.env.GEMINI_API_KEY = 'test-only-fake-key';
  const result = await make([event(1)], { createClient: key => {
    assert.equal(key, 'test-only-fake-key');
    throw new Error('Secret must not be logged or returned');
  } })({});
  assert.equal(result.fallback, true);
  assert.equal(JSON.stringify(result).includes('Secret'), false);
  assert.equal(Object.hasOwn(result, 'error'), false);
});

test('[AC-7] A configured key uses the injected client factory without any external request', async () => {
  process.env.GEMINI_API_KEY = 'test-only-fake-key';
  const result = await make([event(1)], { createClient: key => {
    assert.equal(key, 'test-only-fake-key');
    return fake(async () => answer([pick(1)]));
  } })({});
  assert.equal(result.fallback, false);
});

test('[AC-8] Rate limits and provider/network failures fall back using fresh event data', async () => {
  for (const message of ['429 rate limited', 'Network failure']) {
    let events = [event(1), event(2)];
    const result = await make(events, { listEvents: () => events })({}, fake(async () => {
      events = [event(1, { cancelled_at: 'cancelled' }), event(2, { title: 'Fresh fallback title' })];
      throw new Error(message);
    }));
    assert.equal(result.fallback, true);
    assert.deepEqual(result.recommendations.map(row => row.id), [2]);
    assert.equal(result.recommendations[0].title, 'Fresh fallback title');
  }
});

test('[AC-8] Invalid, oversized, empty and unusable model responses fall back safely', async () => {
  for (const response of [undefined, {}, { text: null }, { text: 'x'.repeat(12001) },
    { text: 'Markdown instead of JSON' }, { text: 'null' }, { text: '[]' },
    { text: '{"recommendations":{}}' }, answer([]), answer([pick(999)]),
    answer([pick(1), pick(1), pick(1), pick(1)]), answer([{ eventId: 1, reason: {} }])]) {
    const result = await make([event(1)])({}, fake(async () => response));
    assert.equal(result.fallback, true);
    assert.deepEqual(result.recommendations.map(row => row.id), [1]);
  }
});

test('[AC-8] Timeout returns fallback and aborts even a provider which never settles', async () => {
  let signal;
  const started = Date.now();
  const result = await make([event(1)])({}, fake(params => {
    signal = params.config.abortSignal;
    return new Promise(() => {});
  }), 15);
  assert.equal(result.fallback, true);
  assert.equal(signal.aborted, true);
  assert.ok(Date.now() - started < 1000);
});

test('[AC-8] Deadline is capped at three seconds, including invalid timeout values', async t => {
  for (const timeout of [undefined, 100000, -1, NaN]) {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    let signal;
    const pending = make([event(1)])({}, fake(params => {
      signal = params.config.abortSignal;
      return new Promise(() => {});
    }), timeout);
    t.mock.timers.tick(3000);
    assert.equal((await pending).fallback, true);
    assert.equal(signal.aborted, true);
    t.mock.timers.reset();
  }
});

test('[AC-8] Success clears the deadline timer instead of later aborting the completed request', async () => {
  let signal;
  const result = await make([event(1)])({}, fake(async params => {
    signal = params.config.abortSignal;
    return answer([pick(1)]);
  }), 10);
  await new Promise(resolve => setTimeout(resolve, 25));
  assert.equal(result.fallback, false);
  assert.equal(signal.aborted, false);
});

test('[AC-7] [AC-29] No eligible events returns an honest empty state without contacting the provider', async () => {
  const result = await make([event(1, { cancelled_at: 'cancelled' })])({}, fake(() => assert.fail('No candidates')));
  assert.deepEqual(result, { recommendations: [], fallback: false });
});

test('[AC-7] All candidates becoming unavailable produces an empty fallback, never invented events', async () => {
  let events = [event(1)];
  const result = await make(events, { listEvents: () => events })({}, fake(async () => {
    events = [];
    return answer([pick(1)]);
  }));
  assert.deepEqual(result, { recommendations: [], fallback: true });
});

test('[AC-7] Candidate list is bounded, ordered and strips fields unrelated to matching', async () => {
  const events = Array.from({ length: 40 }, (_, i) => event(40 - i, { description: 'x'.repeat(2000) }));
  await make(events)({}, fake(async params => {
    const candidates = JSON.parse(params.contents).events;
    assert.equal(candidates.length, 30);
    assert.equal(candidates[0].eventId, 1);
    assert.equal(candidates[29].eventId, 30);
    assert.equal(candidates[0].description.length, 600);
    return answer([pick(1)]);
  }));
});

test('[AC-7] Non-object context and malformed/oversized interests return readable validation errors', async () => {
  for (const context of [null, [], 'coding', { interests: 'coding' }, { interests: [''] },
    { interests: [123] }, { interests: ['x'.repeat(81)] }, { interests: Array(7).fill('AI') }]) {
    await assert.rejects(make([event(1)])(context, fake(() => assert.fail('Invalid input'))), error =>
      error.status === 400 && typeof error.message === 'string');
  }
});
