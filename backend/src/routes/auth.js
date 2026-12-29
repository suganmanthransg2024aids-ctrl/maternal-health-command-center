import { Router } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { getUserRecord, recordLoginAttempt } from '../store.js';
import { asyncRoute } from '../helpers.js';
import {
  SESSION_COOKIE, cookieOptions, createSession, endSession, readToken, requireLogin, verifyPassword,
} from '../auth.js';

const router = Router();
const usernameOf = (req) => String(req.body?.username || '').trim().toUpperCase().slice(0, 64);

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => `${ipKeyGenerator ? ipKeyGenerator(req.ip) : req.ip}|${usernameOf(req)}`,
  message: { success: false, message: 'Too many failed attempts. Try again in 15 minutes.' },
  standardHeaders: true,
  legacyHeaders: false,
});

const publicUser = (u) => ({
  username: u.username, role: u.role, name: u.name, phcs: u.phcs, full_access: u.full_access,
});

router.post('/login', loginLimiter, asyncRoute(async (req, res) => {
  const username = usernameOf(req);
  const user = await getUserRecord(username);
  const ok = await verifyPassword(String(req.body?.password || ''), user?.password);
  recordLoginAttempt(username, user?.role || '', ok);
  if (!ok) return res.status(401).json({ success: false, message: 'Invalid credentials' });

  endSession(readToken(req));
  res.cookie(SESSION_COOKIE, createSession(publicUser(user)), cookieOptions(req));
  res.json({ success: true, ...publicUser(user) });
}));

router.post('/logout', (req, res) => {
  endSession(readToken(req));
  res.clearCookie(SESSION_COOKIE, { ...cookieOptions(req), maxAge: undefined });
  res.json({ success: true });
});

router.get('/me', requireLogin, (req, res) => res.json(req.user));

export default router;
