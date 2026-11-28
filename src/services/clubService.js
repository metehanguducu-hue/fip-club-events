import { findSafeUserById } from '../db/userRepository.js';
import { requireUniversityVerification } from './universityService.js';
import { withEventTransaction, findEvent } from '../db/eventRepository.js';
import { listClubs, findClub, insertClub, addClubMember, removeClubMember, insertClubAnnouncement, listClubAnnouncements } from '../db/clubRepository.js';

const failure = (message, status = 400) => Object.assign(new Error(message), { status });
function actor(userId) {
  if (!Number.isSafeInteger(userId) || userId < 1 || !findSafeUserById(userId)) throw failure('Please sign in', 401);
}
function validId(value, label) {
  if (!Number.isSafeInteger(value) || value < 1) throw failure(`Invalid ${label} ID`);
}
function clubForUser(userId, clubId) {
  validId(clubId, 'club');
  const club = findClub(clubId, userId);
  if (!club) throw failure('Club not found', 404);
  return club;
}
function ownedClub(userId, clubId) {
  actor(userId);
  const club = clubForUser(userId, clubId);
  if (club.organizer_id !== userId) throw failure('Only the club organizer can do this', 403);
  return club;
}
function view(club, userId) {
  return { id: club.id, name: club.name, description: club.description, member_count: club.member_count,
    is_member: Boolean(club.is_member), is_owner: club.organizer_id === userId };
}
function text(value, label, min, max) {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max) throw failure(`${label} must contain ${min}-${max} characters`);
  return value.trim();
}
function details(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw failure('Club details are required');
  const name = text(input.name, 'Club name', 3, 120).normalize('NFKC').replace(/\s+/g, ' ');
  if (name.length < 3 || name.length > 120) throw failure('Club name must contain 3-120 characters');
  return { name, nameKey: name.toLowerCase(), description: input.description === undefined ? '' : text(input.description, 'Description', 0, 1000) };
}

export function getClubsForUser(userId = null) {
  if (userId !== null) actor(userId);
  return listClubs(userId).map(club => view(club, userId));
}
export function createClub(userId, input) {
  actor(userId);
  requireUniversityVerification(userId);
  const fields = details(input);
  try {
    return withEventTransaction(() => {
      const id = insertClub(userId, fields.name, fields.nameKey, fields.description);
      addClubMember(id, userId);
      return view(findClub(id, userId), userId);
    });
  } catch (error) {
    if (error.message.includes('UNIQUE constraint failed: clubs.name_key')) throw failure('A club with this name already exists', 409);
    throw error;
  }
}
export function joinClub(userId, clubId) {
  actor(userId);
  requireUniversityVerification(userId);
  return withEventTransaction(() => {
    clubForUser(userId, clubId);
    addClubMember(clubId, userId);
    return view(findClub(clubId, userId), userId);
  });
}
export function leaveClub(userId, clubId) {
  actor(userId);
  return withEventTransaction(() => {
    const club = clubForUser(userId, clubId);
    if (club.organizer_id === userId) throw failure('The club organizer cannot leave their own club', 409);
    removeClubMember(clubId, userId);
    return { success: true, clubId };
  });
}
// Optional affiliation only. Existing unassigned events require no new privilege.
export function validateEventClub(userId, clubId = null) {
  if (clubId === null) return null;
  return ownedClub(userId, clubId).id;
}
export function publishClubAnnouncement(userId, clubId, input, now = Date.now()) {
  return withEventTransaction(() => {
    ownedClub(userId, clubId);
    requireUniversityVerification(userId);
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw failure('Announcement details are required');
    validId(input.eventId, 'event');
    const message = text(input.message, 'Announcement', 1, 1000);
    const event = findEvent(input.eventId);
    if (!event) throw failure('Event not found', 404);
    if (event.organizer_id !== userId || event.club_id !== clubId) throw failure('Choose your own event linked to this club', 403);
    const start = Date.parse(event.date);
    if (!Number.isSafeInteger(now) || now < 0 || !Number.isFinite(start) || start <= now || event.cancelled_at) throw failure('Only an upcoming, active club event can be announced', 409);
    const id = insertClubAnnouncement(clubId, event.id, userId, message);
    return { success: true, announcementId: id };
  });
}
export function getClubAnnouncements(userId, clubId, offset = 0) {
  actor(userId);
  const club = clubForUser(userId, clubId);
  if (!club.is_member) throw failure('Join this club to read its announcements', 403);
  if (typeof offset === 'string' && /^(0|[1-9]\d{0,6})$/.test(offset)) offset = Number(offset);
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 1000000) throw failure('Invalid announcement page');
  const limit = 20;
  const { total, announcements } = listClubAnnouncements(clubId, limit, offset);
  return { clubId, total, offset, limit, hasMore: offset + announcements.length < total, announcements };
}
