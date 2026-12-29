import crypto from 'crypto';
import { promisify } from 'util';

const scrypt = promisify(crypto.scrypt);
const SCRYPT = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const KEY_LENGTH = 32;

export const LOCKED_PASSWORD = 'locked';
export const MIN_PASSWORD_LENGTH = 12;
export const SESSION_COOKIE = 'ccmc_session';
const SESSION_MAX_MS = 12 * 3600 * 1000;
const SESSION_IDLE_MS = 60 * 60 * 1000;

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt, KEY_LENGTH, SCRYPT);
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}

const dummyHash = hashPassword(crypto.randomBytes(16).toString('hex'));

/** Always does the full hash, so response time does not reveal which users exist. */
export async function verifyPassword(password, stored) {
  const usable = String(stored || '').startsWith('scrypt$');
  const [, salt, key] = (usable ? stored : await dummyHash).split('$');
  const expected = Buffer.from(key, 'base64');
  const actual = await scrypt(String(password), Buffer.from(salt, 'base64'), KEY_LENGTH, SCRYPT);
  return expected.length === KEY_LENGTH && crypto.timingSafeEqual(actual, expected) && usable;
}

export function safeEqual(a, b) {
  const digest = (v) => crypto.createHash('sha256').update(String(v)).digest();
  return crypto.timingSafeEqual(digest(a), digest(b));
}

// ── Sessions ───────────────────────────────────────────────────────────────
// Held in memory: a restart signs everyone out, and no token is ever stored.
const sessions = new Map();
const tokenId = (token) => crypto.createHash('sha256').update(token).digest('hex');

export function createSession(user) {
  const now = Date.now();
  for (const [id, s] of sessions) if (isExpired(s, now)) sessions.delete(id);
  const token = crypto.randomBytes(32).toString('base64url');
  sessions.set(tokenId(token), { user, createdAt: now, lastSeen: now });
  return token;
}

function isExpired(s, now) {
  return now - s.createdAt > SESSION_MAX_MS || now - s.lastSeen > SESSION_IDLE_MS;
}

export function endSession(token) {
  if (token) sessions.delete(tokenId(token));
}

export function readToken(req) {
  for (const part of String(req.headers.cookie || '').split(';')) {
    const [name, value] = part.trim().split('=');
    if (name === SESSION_COOKIE) return value || '';
  }
  return '';
}

export function cookieOptions(req) {
  return { httpOnly: true, sameSite: 'strict', secure: req.secure, path: '/', maxAge: SESSION_MAX_MS };
}

// Automatic browser polling must not keep an unattended screen signed in.
const PASSIVE_PATHS = new Set(['/sync-status']);

/**
 * Requires a signed-in user. The role always comes from the session: whatever
 * role the browser sends is overwritten before any route can read it.
 */
export function requireLogin(req, res, next) {
  const id = tokenId(readToken(req));
  const session = sessions.get(id);
  if (!session || isExpired(session, Date.now())) {
    sessions.delete(id);
    return res.status(401).json({ error: 'Please sign in' });
  }
  if (!PASSIVE_PATHS.has(req.path)) session.lastSeen = Date.now();
  req.user = session.user;
  req.query.role = session.user.role;
  next();
}

export function requireOfficer(req, res, next) {
  if (!req.user?.full_access) return res.status(403).json({ error: 'Only CHO or DMCHO can do this' });
  next();
}
