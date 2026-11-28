import { findSafeUserById } from '../db/userRepository.js';
import { getPastRegisteredEvents } from '../db/registrationRepository.js';

const HISTORY_LIMIT = 20;
const STOP_WORDS = new Set(('a an and are as at be been by can campus club event events for from how in into is it its ' +
  'of on or our the their this to using with your you learn introduction basics workshop seminar session').split(' '));
const failure = (message, status) => Object.assign(new Error(message), { status });
function words(value) {
  const text = typeof value === 'string' ? value.slice(0, 1600).normalize('NFKC').toLowerCase() : '';
  return [...new Set((text.match(/[\p{L}\p{N}]+/gu) || [])
    .filter(word => word.length >= 2 && !STOP_WORDS.has(word)))].slice(0, 80);
}
function eventWords(event) {
  return new Set([...words(event.title), ...words(event.description)]);
}
function overlap(tokens, profile) {
  let matches = 0;
  for (const token of tokens) if (profile.has(token)) matches += 1;
  return matches;
}
function publicResult(event, reason, source) {
  return { id: event.id, title: event.title, description: event.description, date: event.date,
    location: event.location, capacity: event.capacity, registration_count: event.registration_count,
    reason, match_source: source };
}

// Preparation authorizes the trusted caller only. It never reads their history or changes
// provider inputs. The returned function runs AFTER the provider/fallback completes.
export function createHistoryPersonalizer({ findUser = findSafeUserById, listHistory = getPastRegisteredEvents } = {}) {
  return function prepare(context, userId, clock) {
    if (context.useHistory !== undefined && typeof context.useHistory !== 'boolean') {
      throw failure('useHistory must be true or false', 400);
    }
    if (context.useHistory !== true) return result => result;
    if (!Number.isSafeInteger(userId) || userId < 1 || !findUser(userId)) {
      throw failure('Sign in to use your past event registrations', 401);
    }
    const startedAt = clock();
    if (!Number.isSafeInteger(startedAt) || startedAt < 0 || startedAt > 8640000000000000) {
      throw failure('Invalid recommendation time', 400);
    }
    return function personalize(result, candidates, currentEvents) {
      const report = (status, count, recommendations = result.recommendations) => ({
        ...result, recommendations, history: { status, pastRegistrations: count }
      });
      if (!candidates.length) return report('no_candidates', 0);
      let history;
      try { history = listHistory(userId, new Date(startedAt).toISOString(), HISTORY_LIMIT); }
      catch { return report('unavailable', 0); }
      // Recheck the bounded source as well: injected sources cannot invent future or
      // cancelled history, and caller-supplied history arrays/IDs are never read.
      history = history.filter(event => Number.isSafeInteger(event.id) && event.id > 0 &&
        !event.cancelled_at && Number.isFinite(Date.parse(event.date)) && Date.parse(event.date) < startedAt)
        .sort((a, b) => Date.parse(b.date) - Date.parse(a.date) || b.id - a.id).slice(0, HISTORY_LIMIT);
      if (!history.length) return report('empty', 0);
      const profile = new Set(history.flatMap(event => [...eventWords(event)]));
      const interests = new Set(context.interests?.flatMap(words));
      const candidateIds = new Set(candidates.map(event => event.id));
      const picks = new Map(result.recommendations.map((event, rank) => [event.id, { event, rank }]));
      const scores = currentEvents().filter(event => candidateIds.has(event.id)).map(event => {
        const tokens = eventWords(event);
        return { event, historyScore: overlap(tokens, profile), interestScore: overlap(tokens, interests),
          modelRank: picks.get(event.id)?.rank ?? 3 };
      });
      scores.sort((a, b) => b.interestScore - a.interestScore || b.historyScore - a.historyScore ||
        a.modelRank - b.modelRank || Date.parse(a.event.date) - Date.parse(b.event.date) || a.event.id - b.event.id);
      const selected = scores.slice(0, 3);
      if (!selected.some(row => row.historyScore > 0)) return report('no_matches', history.length);
      const recommendations = selected.map(({ event, historyScore, interestScore }) => {
        if (historyScore > 0) return publicResult(event,
          'Shares topics with your past event registrations.', 'history');
        const modelPick = picks.get(event.id);
        if (modelPick && !result.fallback) return publicResult(event, modelPick.event.reason, 'ai');
        if (interestScore > 0) return publicResult(event, 'Matches your selected interests.', 'interests');
        return publicResult(event, 'Upcoming campus event with places available.', 'upcoming');
      });
      return report('applied', history.length, recommendations);
    };
  };
}
