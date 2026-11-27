import bcrypt from 'bcrypt';
import { findUsersByEmail, findSafeUserById, insertUserIfEmailUnused } from '../db/userRepository.js';

function validationError(message) {
  return Object.assign(new Error(message), { status: 400 });
}

export function normalizeEmail(email) {
  if (typeof email !== 'string') throw validationError('Enter a valid email address');
  const normalized = email.trim().toLowerCase();
  if (normalized.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    throw validationError('Enter a valid email address');
  }
  return normalized;
}

function validatePassword(password, registering = false) {
  if (typeof password !== 'string' || !password.length) {
    throw validationError('Password is required');
  }
  if (registering && password.length < 8) {
    throw validationError('Use at least 8 characters for your password');
  }
  if (Buffer.byteLength(password, 'utf8') > 72) {
    throw validationError('Password must be at most 72 UTF-8 bytes');
  }
}

function safeUser(user) {
  return { id: user.id, email: user.email.trim().toLowerCase(), name: user.name };
}

function duplicateError() {
  return Object.assign(new Error('User already exists'), { status: 409 });
}

function normalizeName(name, fallback) {
  if (name === undefined || name === '') return fallback;
  if (typeof name !== 'string' || name.trim().length > 100) {
    throw validationError('Name must be text with at most 100 characters');
  }
  return name.trim() || fallback;
}

export async function registerUser(email, password, name) {
  const normalized = normalizeEmail(email);
  validatePassword(password, true);
  const displayName = normalizeName(name, normalized);
  // An existing Google account cannot acquire a password through registration.
  if (findUsersByEmail(normalized).length) throw duplicateError();
  const hash = await bcrypt.hash(password, 10);
  const user = insertUserIfEmailUnused(normalized, hash, displayName);
  if (!user) throw duplicateError();
  return safeUser(user);
}

export async function validateUser(email, password) {
  const normalized = normalizeEmail(email);
  validatePassword(password);
  const users = findUsersByEmail(normalized);
  // Never select an arbitrary account for ambiguous historical addresses.
  if (users.length !== 1 || !users[0].password_hash) return null;
  if (!await bcrypt.compare(password, users[0].password_hash)) return null;
  return safeUser(users[0]);
}

export function findUserByEmail(email) {
  const users = findUsersByEmail(normalizeEmail(email));
  return users.length === 1 ? safeUser(users[0]) : null;
}

export function findUserById(id) {
  const user = findSafeUserById(id);
  return user ? safeUser(user) : null;
}

export function signInWithGoogle(profile) {
  const entry = profile?.emails?.[0];
  // Only a verified Google email may link to an existing local account.
  if (!(entry?.verified === true || profile?._json?.email_verified === true)) return null;
  let email;
  try { email = normalizeEmail(entry?.value); } catch { return null; }
  const users = findUsersByEmail(email);
  if (users.length > 1) return null;
  if (users.length === 1) return safeUser(users[0]);
  const name = typeof profile.displayName === 'string' ? profile.displayName.trim().slice(0, 100) : email;
  const created = insertUserIfEmailUnused(email, null, name || email);
  return created ? safeUser(created) : findUserByEmail(email);
}
