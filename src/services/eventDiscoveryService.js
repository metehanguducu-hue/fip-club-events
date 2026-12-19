function invalid(message) {
  throw Object.assign(new Error(message), { status: 400 });
}

// Apply the same public discovery rules independently of HTTP query syntax.
export function filterEvents(events, filters, userId, now) {
  if (!filters || typeof filters !== 'object' || Array.isArray(filters)) invalid('Invalid event filters');
  const { q = '', status = 'all', view = 'all' } = filters;
  if (typeof q !== 'string' || q.length > 120) invalid('Search must contain at most 120 characters');
  if (!['all', 'upcoming', 'available', 'full', 'past', 'cancelled'].includes(status)) invalid('Invalid event status filter');
  if (!['all', 'registered', 'organized'].includes(view)) invalid('Invalid personal event filter');
  if (view !== 'all' && userId == null) {
    throw Object.assign(new Error('Sign in to use personal event filters'), { status: 401 });
  }
  const query = q.trim().normalize('NFKC').toLowerCase().replaceAll('ς', 'σ');
  return events.filter(event => {
    const startsAt = Date.parse(event.date);
    const active = !event.cancelled_at;
    const upcoming = active && Number.isFinite(startsAt) && Number.isFinite(now) && startsAt > now;
    const full = event.registration_count >= event.capacity;
    if (status === 'upcoming' && !upcoming) return false;
    if (status === 'available' && !(upcoming && !full)) return false;
    if (status === 'full' && !(upcoming && full)) return false;
    if (status === 'past' && !(active && Number.isFinite(startsAt) && Number.isFinite(now) && startsAt <= now)) return false;
    if (status === 'cancelled' && active) return false;
    if (view === 'registered' && !event.is_registered) return false;
    if (view === 'organized' && event.organizer_id !== userId) return false;
    const text = [event.title, event.description, event.location].join(' ').normalize('NFKC').toLowerCase().replaceAll('ς', 'σ');
    return text.includes(query);
  });
}
