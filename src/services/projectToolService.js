import { authenticateMcpToken } from './toolAuthService.js';
import { getEventsForUser, registerUserForEvent } from './eventService.js';
import { getRecommendations } from './recommendation.js';

export async function callProjectTool(name, args = {}, now = Date.now()) {
  if (!args || typeof args !== 'object' || Array.isArray(args)) throw Object.assign(new Error('Tool arguments must be an object'), { status: 400 });
  const user = authenticateMcpToken(args.token, now);
  if (args.userId !== undefined && args.userId !== user.id) throw Object.assign(new Error('You cannot act as another user'), { status: 403 });
  if (name === 'list_club_events') return getEventsForUser(user.id, now).filter(event => !event.cancelled_at && Date.parse(event.date) > now);
  if (name === 'register_event') {
    if (!Number.isSafeInteger(args.eventId) || args.eventId < 1) throw Object.assign(new Error('Invalid event ID'), { status: 400 });
    return registerUserForEvent(user.id, args.eventId, now);
  }
  if (name === 'recommend_events') return getRecommendations(args.userContext ?? {}, null, undefined, user.id);
  throw Object.assign(new Error('Unknown project tool'), { status: 400 });
}
