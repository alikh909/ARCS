import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { one, run } from '../database/db.mjs';
import { digest, hashPassword, verifyPassword } from '../services/password.mjs';
import { enrolled, requireRule } from '../services/tutoring.mjs';

const production = process.env.NODE_ENV === 'production';
const cookieOptions = { httpOnly: true, sameSite: 'strict', secure: production && process.env.SECURE_COOKIE !== '0', path: '/' };
const profile = 'SELECT id,name,email,universityId,role FROM users';
const dummyHash = hashPassword('unused');
const cookie = (req) => /(?:^|;\s*)arcs=([0-9a-f]{64})(?:;|$)/.exec(req.headers.cookie || '')?.[1];
export const auth = Router();
function signIn(req, res, userId, remember = false) {
  const token = randomBytes(32).toString('hex');
  const lifetime = (remember === true ? 30 * 24 : 12) * 3600000;
  run('DELETE FROM auth_sessions WHERE expires<=?', Date.now());
  if (cookie(req)) run('DELETE FROM auth_sessions WHERE token=?', digest(cookie(req)));
  run('INSERT INTO auth_sessions VALUES (?,?,?)', digest(token), userId, Date.now() + lifetime);
  res.cookie('arcs', token, { ...cookieOptions, ...(remember === true ? { maxAge: lifetime } : {}) });
  res.json(one(profile + ' WHERE id=?', userId));
}
const demoEnabled = !production && process.env.SEED_DEMO === '1';
auth.post('/login', (req, res) => {
  const { email, password, role, remember } = req.body || {};
  requireRule(typeof email === 'string' && email.length <= 254 && /^[^\s@]+@[^\s@]+$/.test(email.trim()) &&
    typeof password === 'string' && password.length > 0 && password.length <= 256, 'Enter a valid email and password.');
  const user = one('SELECT id,password,role FROM users WHERE email=?', email.trim().toLowerCase());
  const valid = verifyPassword(password, user?.password || dummyHash);
  if (user && valid && user.role === role) return signIn(req, res, user.id, remember);
  if (demoEnabled && ['junior','senior','faculty'].includes(role)) {
    const demo = one('SELECT id FROM users WHERE email=? AND role=?', role + '@ku.example', role);
    requireRule(demo, 'Demo accounts are unavailable.', 503);
    return signIn(req, res, demo.id, remember);
  }
  requireRule(false, 'Email, password, or selected role is incorrect.', 401);
});
auth.post('/logout', (req, res) => {
  if (cookie(req)) run('DELETE FROM auth_sessions WHERE token=?', digest(cookie(req)));
  res.clearCookie('arcs', cookieOptions).sendStatus(204);
});
export function authenticate(req, res, next) {
  const token = cookie(req);
  const session = token && one('SELECT userId FROM auth_sessions WHERE token=? AND expires>?', digest(token), Date.now());
  requireRule(session, 'Please log in.', 401);
  req.user = one(profile + ' WHERE id=?', session.userId);
  next();
}
auth.get('/me', authenticate, (req, res) => res.json({ ...req.user, enrolled: enrolled(req.user.id) }));
export const role = (expected) => (req, res, next) => {
  requireRule(req.user.role === expected, 'Access denied.', 403);
  next();
};
