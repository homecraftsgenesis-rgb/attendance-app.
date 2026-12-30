import { clearCookie, guard, isJson, passwordOk, query, sessionCookie } from '../lib/server.js';

export default guard(async (req, res) => {
  if (req.method === 'DELETE') {
    res.setHeader('Set-Cookie', clearCookie);
    return res.status(200).json({ ok: true });
  }
  if (req.method !== 'POST' || !isJson(req)) return res.status(405).json({ error: 'Not allowed.' });

  // Every try is recorded before the password is checked: 10 tries per address in 15 minutes.
  const ip = String(req.headers['x-real-ip'] || 'unknown').slice(0, 64);
  await query("DELETE FROM login_attempts WHERE at < now() - interval '15 minutes'");
  await query('INSERT INTO login_attempts (ip) VALUES ($1)', [ip]);
  const [{ n }] = await query('SELECT count(*)::int AS n FROM login_attempts WHERE ip = $1', [ip]);
  if (n > 10) return res.status(429).json({ error: 'Too many tries. Wait 15 minutes and try again.' });

  if (!passwordOk(req.body?.password)) return res.status(401).json({ error: 'That password isn’t right.' });
  await query('DELETE FROM login_attempts WHERE ip = $1', [ip]);
  res.setHeader('Set-Cookie', sessionCookie());
  res.status(200).json({ ok: true });
});
