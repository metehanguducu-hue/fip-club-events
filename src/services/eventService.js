import { getDb } from '../db/db.js';
import { getRegisteredEventIds } from '../db/registrationRepository.js';
import { insertEvent } from '../db/eventRepository.js';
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

export function createEvent(userId, input, now = Date.now()) {
  // Any signed-in user can organize the event they create; identity never comes
  // from the request body. Check here as well so non-HTTP callers share the rule.
  if (!Number.isSafeInteger(userId) || userId < 1 || !findSafeUserById(userId)) {
    throw eventError('Sign in before creating an event', 401);
  }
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
  const id = insertEvent(userId, { title, description, location, capacity: input.capacity, date: new Date(timestamp).toISOString() });
  return getEventById(id);
}

export function getEventsForUser(userId = null) {
  const registeredIds = new Set(userId == null ? [] : getRegisteredEventIds(userId));
  return getEvents().map((event) => ({
    ...event,
    is_registered: registeredIds.has(event.id)
  }));
}

export function getEvents() {
  const db = getDb();
  const events = db.prepare(`
    SELECT e.*, 
           (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id) as registration_count
    FROM events e
    ORDER BY e.date ASC
  `).all();
  return events;
}

export function getEventById(eventId) {
  const db = getDb();
  const event = db.prepare(`
    SELECT e.*, 
           (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id) as registration_count
    FROM events e
    WHERE e.id = ?
  `).get(eventId);
  return event;
}

export function registerUserForEvent(userId, eventId) {
  const db = getDb();

  // Begin transaction for atomicity and capacity control
  db.exec('BEGIN TRANSACTION;');

  try {
    // 1. Check if event exists and get capacity
    const event = db.prepare('SELECT * FROM events WHERE id = ?').get(eventId);
    if (!event) {
      const err = new Error('Event not found');
      err.status = 404;
      throw err;
    }

    // 2. Check if user exists
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    if (!user) {
      const err = new Error('User not found');
      err.status = 404;
      throw err;
    }

    // 3. Check for duplicate registration (AC-9)
    const existingRegistration = db.prepare(
      'SELECT * FROM registrations WHERE user_id = ? AND event_id = ?'
    ).get(userId, eventId);

    if (existingRegistration) {
      const err = new Error('Already registered for this event');
      err.status = 409;
      throw err;
    }

    // 4. Check capacity (AC-2)
    const regCountRow = db.prepare(
      'SELECT COUNT(*) as count FROM registrations WHERE event_id = ?'
    ).get(eventId);
    const currentCount = regCountRow.count;

    if (currentCount >= event.capacity) {
      const err = new Error('This event is full');
      err.status = 409;
      throw err;
    }

    // 5. Insert registration (AC-1)
    const result = db.prepare(
      'INSERT INTO registrations (user_id, event_id) VALUES (?, ?)'
    ).run(userId, eventId);

    db.exec('COMMIT;');
    return { success: true, registrationId: result.lastInsertRowid };
  } catch (error) {
    db.exec('ROLLBACK;');
    throw error;
  }
}
