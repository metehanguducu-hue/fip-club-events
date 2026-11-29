import { findSafeUserById } from '../db/userRepository.js';
import { findEvent, withEventTransaction } from '../db/eventRepository.js';
import { attendancePage, checkedInCount, eventRegistration, saveAttendance, clearAttendance } from '../db/attendanceRepository.js';
import { universityStatus, requireUniversityVerification } from './universityService.js';

const failure = (message, status) => Object.assign(new Error(message), { status });
function positiveId(value) {
  if (!Number.isSafeInteger(value) || value < 1) throw failure('Invalid event or registration ID', 400);
}
function ownedEvent(actorId, eventId) {
  if (!Number.isSafeInteger(actorId) || actorId < 1 || !findSafeUserById(actorId)) throw failure('Please sign in', 401);
  positiveId(eventId);
  const event = findEvent(eventId);
  if (!event) throw failure('Event not found', 404);
  if (event.organizer_id !== actorId) throw failure('Only the event organizer can manage attendance', 403);
  return event;
}
function markingReason(event, now) {
  const startsAt = Date.parse(event.date);
  if (event.cancelled_at) return 'This event is cancelled. Attendance is read-only.';
  if (!Number.isSafeInteger(now) || now < 0 || now > 8640000000000000 || !Number.isFinite(startsAt)) return 'Attendance is unavailable because the event time is invalid.';
  if (startsAt > now) return 'Attendance opens at the event start time.';
  return null;
}

export function getEventAttendance(actorId, eventId, offset = 0, now = Date.now()) {
  return withEventTransaction(() => {
    const event = ownedEvent(actorId, eventId);
    if (typeof offset === 'string' && /^(0|[1-9]\d{0,6})$/.test(offset)) offset = Number(offset);
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > 1000000) throw failure('Invalid attendance page', 400);
    const limit = 50;
    const reason = markingReason(event, now) || (universityStatus(actorId).verified ? null : 'Verify your university email to record attendance.');
    const registrations = attendancePage(eventId, limit, offset).map(row => ({
      registrationId: row.registrationId,
      name: typeof row.name === 'string' && row.name.trim() && !row.name.includes('@') ? row.name.trim().slice(0, 100) : 'Student',
      registeredAt: row.registeredAt,
      checkedInAt: row.checkedInAt
    }));
    return { eventId, total: event.registration_count, checkedIn: checkedInCount(eventId), offset, limit,
      hasMore: offset + registrations.length < event.registration_count, canMark: reason === null, reason, registrations };
  });
}

export function setEventAttendance(actorId, eventId, registrationId, input, now = Date.now()) {
  return withEventTransaction(() => {
    const event = ownedEvent(actorId, eventId);
    requireUniversityVerification(actorId);
    positiveId(registrationId);
    if (!input || typeof input !== 'object' || Array.isArray(input) || typeof input.attended !== 'boolean') throw failure('Attendance must be true or false', 400);
    const reason = markingReason(event, now);
    if (reason) throw failure(reason, 409);
    if (!eventRegistration(eventId, registrationId)) throw failure('Registration not found for this event', 404);
    if (input.attended) saveAttendance(registrationId, actorId, new Date(now).toISOString());
    else clearAttendance(registrationId);
    return { success: true };
  });
}
