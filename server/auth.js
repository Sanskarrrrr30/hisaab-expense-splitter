import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { HttpError, text } from './validate.js';

const scryptAsync = promisify(scrypt);
const COOKIE = 'session';
const WEEK = 7 * 24 * 60 * 60 * 1000;

// Passwords are never stored. We store a salted hash that cannot be reversed.
async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = await scryptAsync(password, salt, 64);
  return `${salt}:${hash.toString('hex')}`;
}

async function passwordMatches(password, stored) {
  const [salt, hash] = stored.split(':');
  if (!hash) return false; // demo accounts have no password
  const attempt = await scryptAsync(password, salt, 64);
  return timingSafeEqual(attempt, Buffer.from(hash, 'hex'));
}

const hashToken = (token) => createHash('sha256').update(token).digest('hex');

function readToken(req) {
  const match = (req.headers.cookie ?? '').match(/(?:^|;\s*)session=([a-f0-9]{64})/);
  return match?.[1];
}

const cookieOptions = {
  httpOnly: true, // JavaScript in the page cannot read it
  sameSite: 'lax', // other websites cannot send POST requests with it
  secure: process.env.NODE_ENV === 'production',
  path: '/',
};

async function startSession(db, res, userId) {
  const token = randomBytes(32).toString('hex');
  await db.query('DELETE FROM sessions WHERE expires_at < now()');
  await db.query('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)', [
    hashToken(token),
    userId,
    new Date(Date.now() + WEEK).toISOString(),
  ]);
  res.cookie(COOKIE, token, { ...cookieOptions, maxAge: WEEK });
}

// Runs before protected routes. Puts the signed-in user on req.user.
export function requireUser(db) {
  return async (req, res, next) => {
    const token = readToken(req);
    const { rows } = token
      ? await db.query(
          `SELECT u.id, u.name, u.email FROM sessions s JOIN users u ON u.id = s.user_id
           WHERE s.token_hash = $1 AND s.expires_at > now()`,
          [hashToken(token)],
        )
      : { rows: [] };
    if (!rows[0]) throw new HttpError(401, 'Sign in to continue.');
    req.user = rows[0];
    next();
  };
}

export function authRoutes(db, startDemo) {
  const router = Router();
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many tries. Wait 15 minutes, then try again.' },
  });

  router.post('/register', limiter, async (req, res) => {
    const name = text(req.body.name, 'your name', 40);
    const email = text(req.body.email, 'your email', 200).toLowerCase();
    const password = req.body.password;
    if (!/^\S+@\S+\.\S+$/.test(email)) throw new HttpError(400, 'Enter a valid email address.');
    if (typeof password !== 'string' || password.length < 8 || password.length > 200) {
      throw new HttpError(400, 'Use a password with at least 8 characters.');
    }
    const { rows } = await db.query(
      `INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3)
       ON CONFLICT (email) DO NOTHING RETURNING id, name, email`,
      [name, email, await hashPassword(password)],
    );
    if (!rows[0]) throw new HttpError(409, 'That email already has an account. Sign in instead.');
    await startSession(db, res, rows[0].id);
    res.status(201).json({ user: rows[0] });
  });

  router.post('/login', limiter, async (req, res) => {
    const email = text(req.body.email, 'your email', 200).toLowerCase();
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    const { rows } = await db.query('SELECT * FROM users WHERE email = $1', [email]);
    const user = rows[0];
    if (!user || !(await passwordMatches(password, user.password_hash))) {
      throw new HttpError(401, 'Email or password is wrong.');
    }
    await startSession(db, res, user.id);
    res.json({ user: { id: user.id, name: user.name, email: user.email } });
  });

  // Opens a private sample trip without signing up.
  router.post('/demo', limiter, async (req, res) => {
    const user = await startDemo(db);
    await startSession(db, res, user.id);
    res.status(201).json({ user });
  });

  router.post('/logout', async (req, res) => {
    const token = readToken(req);
    if (token) await db.query('DELETE FROM sessions WHERE token_hash = $1', [hashToken(token)]);
    res.clearCookie(COOKIE, cookieOptions);
    res.status(204).end();
  });

  router.get('/me', requireUser(db), (req, res) => res.json({ user: req.user }));

  return router;
}
