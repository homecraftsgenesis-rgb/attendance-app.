import { createHmac, timingSafeEqual } from 'node:crypto';
import { neon } from '@neondatabase/serverless';

const DAYS = 30;
const COOKIE = 'attendance_session';
let sql, tables;

// Returns a message when a required setting is missing, so the app stays locked until it is set up.
export function setupProblem() {
  if ((process.env.APP_PASSWORD || '').length < 12) return 'Add an APP_PASSWORD of at least 12 characters in Vercel, then redeploy.';
  if (!(process.env.DATABASE_URL || process.env.POSTGRES_URL)) return 'Connect a Neon database to this project in Vercel, then redeploy.';
  return '';
}

export async function query(text, params = []) {
  sql ??= neon(process.env.DATABASE_URL || process.env.POSTGRES_URL);
  tables ??= (async () => {
    await sql.query(`CREATE TABLE IF NOT EXISTS attendance_days (
      day date PRIMARY KEY, status text NOT NULL, hours numeric(5,2) NOT NULL DEFAULT 0, remarks text NOT NULL DEFAULT '')`);
    await sql.query('CREATE TABLE IF NOT EXISTS attendance_profile (id int PRIMARY KEY CHECK (id = 1), data jsonb NOT NULL)');
    await sql.query('CREATE TABLE IF NOT EXISTS login_attempts (ip text NOT NULL, at timestamptz NOT NULL DEFAULT now())');
  })().catch(e => { tables = undefined; throw e; });
  await tables;
  return sql.query(text, params);
}

const mac = s => createHmac('sha256', process.env.APP_PASSWORD).update(s).digest();
const same = (a, b) => a.length === b.length && timingSafeEqual(a, b);

export const passwordOk = p => typeof p === 'string' && same(mac('check:' + p), mac('check:' + process.env.APP_PASSWORD));

// The cookie holds only an expiry time and a signature. Changing APP_PASSWORD signs every device out.
export function sessionCookie() {
  const until = String(Date.now() + DAYS * 864e5);
  return `${COOKIE}=${until}.${mac('session:' + until).toString('hex')}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${DAYS * 86400}`;
}
export const clearCookie = `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;

export function signedIn(req) {
  const m = (req.headers.cookie || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=(\\d{1,16})\\.([0-9a-f]{64})(?:;|$)`));
  return !!m && +m[1] > Date.now() && same(Buffer.from(m[2], 'hex'), mac('session:' + m[1]));
}

export const isJson = req => (req.headers['content-type'] || '').startsWith('application/json');

export function guard(handler) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const problem = setupProblem();
      if (problem) return res.status(503).json({ error: problem });
      await handler(req, res);
    } catch (e) {
      console.error(e);
      if (!res.headersSent) res.status(500).json({ error: 'Something went wrong on the server.' });
    }
  };
}
