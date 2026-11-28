import { requireUniversityVerification } from './universityService.js';
import { randomBytes, createHash } from 'node:crypto';
import { findUserById } from './authService.js';
import { saveSessionToken, findActiveToken, revokeSessionTokens } from '../db/toolTokenRepository.js';

const TTL = 15 * 60 * 1000;
const failure = (message, status) => Object.assign(new Error(message), { status });
const hash = token => createHash('sha256').update(token).digest('hex');
function validateClock(now) {
  if (!Number.isSafeInteger(now) || now < 0 || now > 8640000000000000 - TTL) throw failure('Invalid token time', 400);
}
function validateSession(sessionId) {
  if (typeof sessionId !== 'string' || !sessionId || sessionId.length > 200) throw failure('Sign in to manage MCP access', 401);
}
export function issueMcpToken(userId, sessionId, now = Date.now()) {
  validateClock(now);
  validateSession(sessionId);
  if (!Number.isSafeInteger(userId) || userId < 1 || !findUserById(userId)) throw failure('Sign in to manage MCP access', 401);
  requireUniversityVerification(userId);
  const token = `mcp_${randomBytes(32).toString('base64url')}`;
  const expiresAt = now + TTL;
  saveSessionToken(hash(token), userId, sessionId, expiresAt, now);
  return { token, expiresAt: new Date(expiresAt).toISOString() };
}
export function authenticateMcpToken(token, now = Date.now()) {
  validateClock(now);
  if (typeof token !== 'string' || !/^mcp_[A-Za-z0-9_-]{43}$/.test(token)) throw failure('A valid MCP access token is required', 401);
  const row = findActiveToken(hash(token), now);
  if (!row) throw failure('MCP token is expired, revoked or invalid', 401);
  const user = findUserById(row.user_id);
  if (!user) throw failure('MCP account is unavailable', 401);
  requireUniversityVerification(user.id);
  return user;
}
export function revokeMcpSession(sessionId, now = Date.now()) {
  validateClock(now);
  validateSession(sessionId);
  revokeSessionTokens(sessionId, now);
}
