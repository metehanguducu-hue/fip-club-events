import { requireUniversityVerification } from './universityService.js';
import { getRegisteredEventIds, deleteRegistration, listEventAttendees } from '../db/registrationRepository.js';
import { filterEvents } from './eventDiscoveryService.js';
import { validateEventClub } from './clubService.js';
import { insertEvent, listEvents, findEvent, saveEvent, markEventCancelled, withEventTransaction, hasRegistration, insertRegistration } from '../db/eventRepository.js';
import { findSafeUserById } from '../db/userRepository.js';

function eventError(message, status = 400) {
  return Object.assign(new Error(message), { status });
}

function eventText(value, label, min, max) {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max) {
    throw eventError(`${label} must contain ${min}-${max} characters`);
  }
  return value.trim();
}

function requireActor(userId) {
  if (!Number.isSafeInteger(userId) || userId < 1 || !findSafeUserById(userId)) {
    throw eventError('Sign in to manage events', 401);
  }
}

function validateEventInput(input, now) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw eventError('Event details are required');
  }
  const title = eventText(input.title, 'Title', 3, 120);
  const description = input.description === undefined ? '' : eventText(input.description, 'Description', 0, 2000);
  const location = eventText(input.location, 'Location', 1, 160);
  if (!Number.isSafeInteger(input.capacity) || input.capacity < 1 || input.capacity > 100000) {
    throw eventError('Capacity must be a whole number from 1 to 100000');
  }
  // Require an explicit timezone. The form converts local date/time to UTC.
  if (typeof input.date !== 'string' || input.date.length > 35 ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(input.date)) {
    throw eventError('Choose a valid date and time with a timezone');
  }
  const [year, month, day] = input.date.slice(0, 10).split('-').map(Number);
  const [hours, minutes, seconds] = input.date.slice(11, 19).split(':').map(Number);
  const timestamp = Date.parse(input.date);
  if (hours > 23 || minutes > 59 || seconds > 59 || month < 1 || month > 12 || day < 1 || day > new Date(Date.UTC(year, month, 0)).getUTCDate() ||
      !Number.isFinite(timestamp) || timestamp <= now) {
    throw eventError('Event date and time must be valid and in the future');
  }
  return { title, description, location, capacity: input.capacity, date: new Date(timestamp).toISOString() };
}

export function createEvent(userId, input, now = Date.now()) {
  requireActor(userId);
  requireUniversityVerification(userId);
  const fields = validateEventInput(input, now);
  fields.clubId = validateEventClub(userId, input.clubId);
  const id = insertEvent(userId, fields);
  return getEventById(id);
}

function ownedEvent(userId, eventId) {
  requireActor(userId);
  if (!Number.isSafeInteger(eventId) || eventId < 1) throw eventError('Invalid event ID');
  const event = findEvent(eventId);
  if (!event) throw eventError('Event not found', 404);
  if (event.organizer_id !== userId) throw eventError('Only the organizer can manage this event', 403);
  return event;
}

export function updateEvent(userId, eventId, input, now = Date.now()) {
  return withEventTransaction(() => {
    const event = ownedEvent(userId, eventId);
    requireUniversityVerification(userId);
    if (event.cancelled_at) throw eventError('This event is cancelled', 409);
    if (Date.parse(event.date) <= now) throw eventError('An event that has started cannot be edited', 409);
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw eventError('Event details are required');
    const keys = ['title', 'description', 'date', 'location', 'capacity', 'clubId'];
    const changes = Object.fromEntries(keys.filter(key => Object.hasOwn(input, key)).map(key => [key, input[key]]));
    if (!Object.keys(changes).length) throw eventError('Provide event fields to update');
    const fields = validateEventInput({ ...event, ...changes }, now);
    fields.clubId = Object.hasOwn(changes, 'clubId') ? validateEventClub(userId, changes.clubId) : event.club_id;
    if (fields.capacity < event.registration_count) throw eventError('Capacity cannot be less than current registrations', 409);
    return saveEvent(eventId, fields);
  });
}

export function cancelEvent(userId, eventId, now = Date.now()) {
  return withEventTransaction(() => {
    const event = ownedEvent(userId, eventId);
    if (event.cancelled_at) return event;
    if (Date.parse(event.date) <= now) throw eventError('An event that has started cannot be cancelled', 409);
    return markEventCancelled(eventId, new Date(now).toISOString());
  });
}

function registrationDeadline(event) {
  return Date.parse(event.date) - 24 * 60 * 60 * 1000;
}

export function getEventsForUser(userId = null, now = Date.now(), filters = {}) {
  if (filters?.view && filters.view !== 'all') requireActor(userId);
  const registeredIds = new Set(userId == null ? [] : getRegisteredEventIds(userId));
  const events = getEvents().map(event => {
    const registered = registeredIds.has(event.id);
    const deadline = registrationDeadline(event);
    return {
      ...event,
      is_registered: registered,
      can_cancel_registration: registered && !event.cancelled_at && Number.isFinite(deadline) && Number.isFinite(now) && now <= deadline,
      registration_cancellation_deadline: registered && !event.cancelled_at && Number.isFinite(deadline)
        ? new Date(deadline).toISOString() : null
    };
  });
  return filterEvents(events, filters, userId, now);
}

export function getEventAttendees(userId, eventId, offset = 0) {
  const event = ownedEvent(userId, eventId);
  if (typeof offset === 'string' && /^(0|[1-9]\d{0,6})$/.test(offset)) offset = Number(offset);
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 1000000) throw eventError('Invalid attendee page');
  const limit = 50;
  const attendees = listEventAttendees(eventId, limit, offset).map(row => ({
    // Some legacy accounts use their email as a display name. Do not expose it in a roster.
    name: typeof row.name === 'string' && row.name.trim() && !row.name.includes('@') ? row.name.trim().slice(0, 100) : 'Student',
    registeredAt: row.registeredAt
  }));
  return { eventId, total: event.registration_count, offset, limit, hasMore: offset + attendees.length < event.registration_count, attendees };
}

export function getEvents() {
  return listEvents();
}

export function getEventById(eventId) {
  return findEvent(eventId);
}

export function registerUserForEvent(userId, eventId, now = Date.now()) {
  return withEventTransaction(() => {
    const event = findEvent(eventId);
    if (!event) throw eventError('Event not found', 404);
    if (!findSafeUserById(userId)) throw eventError('User not found', 404);
    requireUniversityVerification(userId);
    if (event.cancelled_at) throw eventError('This event is cancelled', 409);
    const startsAt = Date.parse(event.date);
    // A button's state cannot enforce the cutoff: check the server clock in this transaction.
    if (!Number.isFinite(startsAt) || !Number.isFinite(now) || now < 0 || startsAt <= now) {
      throw eventError('Registration is closed: this event has started or its date is invalid', 409);
    }
    if (hasRegistration(userId, eventId)) throw eventError('Already registered for this event', 409);
    if (event.registration_count >= event.capacity) throw eventError('This event is full', 409);
    return { success: true, registrationId: insertRegistration(userId, eventId) };
  });
}

export function cancelEventRegistration(userId, eventId, now = Date.now()) {
  return withEventTransaction(() => {
    requireActor(userId);
    if (!Number.isSafeInteger(eventId) || eventId < 1) throw eventError('Invalid event ID');
    const event = findEvent(eventId);
    if (!event) throw eventError('Event not found', 404);
    if (event.cancelled_at) throw eventError('This event is cancelled; existing registrations are kept', 409);
    if (!hasRegistration(userId, eventId)) throw eventError('You are not registered for this event', 404);
    const deadline = registrationDeadline(event);
    // Inclusive cutoff: exactly 24 hours before start is allowed. Invalid dates fail closed.
    if (!Number.isFinite(deadline) || !Number.isFinite(now) || now > deadline) {
      throw eventError('Registration cancellation closes 24 hours before the event starts', 409);
    }
    if (deleteRegistration(userId, eventId) !== 1) throw eventError('Registration could not be cancelled', 409);
    return { success: true, eventId };
  });
}
