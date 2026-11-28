import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { findSafeUserById } from '../db/userRepository.js';
import { findUniversityVerification, reserveUniversityChallenge, markUniversityDelivery, checkUniversityChallenge } from '../db/universityRepository.js';
import { sendVerificationEmail } from '../integrations/verificationMail.js';

const failure = (message, status) => Object.assign(new Error(message), { status });
function actor(userId) {
  if (!Number.isSafeInteger(userId) || userId < 1 || !findSafeUserById(userId)) throw failure('Please sign in', 401);
}
function clock() {
  const now = Date.now();
  if (!Number.isSafeInteger(now) || now < 0 || now > 8640000000000000 - 600000) throw failure('Verification temporarily unavailable', 503);
  return now;
}
function digest(row, code) {
  const secret = process.env.SESSION_SECRET;
  if (typeof secret !== 'string' || secret.length < 16) throw failure('Verification temporarily unavailable', 503);
  return createHmac('sha256', secret).update(JSON.stringify([row.id, row.user_id, row.email, code])).digest('hex');
}
export function universityStatus(userId) {
  actor(userId);
  const row = findUniversityVerification(userId);
  return row ? { verified: true, email: row.email } : { verified: false, email: null };
}
export function requireUniversityVerification(userId) {
  if (!universityStatus(userId).verified) throw failure('Verify your @tu-sofia.bg university email before using this feature', 403);
}
export async function requestUniversityCode(userId, email, send = sendVerificationEmail) {
  actor(userId);
  if (findUniversityVerification(userId)) throw failure('Your university email is already verified', 409);
  if (typeof email !== 'string') throw failure('Enter your @tu-sofia.bg university email', 400);
  email = email.trim().toLowerCase();
  // Exact domain, no subdomains, suffix tricks, whitespace, Unicode or mail headers.
  if (email.length > 254 || !/^[a-z0-9]+(?:[._+-][a-z0-9]+)*@tu-sofia\.bg$/.test(email)) throw failure('Enter your @tu-sofia.bg university email', 400);
  const now = clock();
  const code = String(randomInt(100000000)).padStart(8, '0');
  const row = { id: randomBytes(16).toString('hex'), user_id: userId, email, created_at: now, expires_at: now + 600000 };
  row.code_hash = digest(row, code);
  const reserved = reserveUniversityChallenge(row, recent => recent.user_count >= 5 || recent.email_count >= 10 ||
    (recent.last_request !== null && now - recent.last_request < 60000));
  if (!reserved) throw failure('Please wait at least one minute before requesting another code. Hourly limits also apply.', 429);
  try { await send(email, code); }
  catch {
    markUniversityDelivery(row.id, false);
    throw failure('Could not send verification email. Please try again later.', 503);
  }
  markUniversityDelivery(row.id, true);
  return { sent: true, expiresInSeconds: 600 };
}
export function confirmUniversityCode(userId, code) {
  actor(userId);
  if (findUniversityVerification(userId)) throw failure('Your university email is already verified', 409);
  if (typeof code !== 'string' || !/^\d{8}$/.test(code)) throw failure('Enter the eight-digit code from your university inbox', 400);
  const now = clock();
  const result = checkUniversityChallenge(userId, now, row =>
    timingSafeEqual(Buffer.from(row.code_hash, 'hex'), Buffer.from(digest(row, code), 'hex')));
  if (result === 'unavailable') throw failure('This university address cannot be linked to this account', 409);
  if (result !== 'verified') throw failure('Code is incorrect, expired or no longer usable. Request a new code if needed.', 400);
  return universityStatus(userId);
}
