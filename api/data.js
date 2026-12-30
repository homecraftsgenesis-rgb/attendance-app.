import { guard, isJson, query, signedIn } from '../lib/server.js';

const STATUSES = ['Present', 'Weekly off', 'Annual leave', 'Sick leave', 'Bank holiday', 'Absent'];
const FIELDS = ['name', 'position', 'company', 'week', 'manager'];
const plain = v => v && typeof v === 'object' && !Array.isArray(v);
const realDate = s => /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;

function cleanDays(days) {
  if (!plain(days) || Object.keys(days).length > 5000) return null;
  const rows = [];
  for (const [day, e] of Object.entries(days)) {
    if (!realDate(day)) return null;
    if (e === null) { rows.push({ day, status: null }); continue; }
    if (!plain(e) || !STATUSES.includes(e.s) || typeof e.h !== 'number' || !(e.h >= 0 && e.h <= 24)) return null;
    rows.push({ day, status: e.s, hours: e.h, remarks: String(e.r ?? '').slice(0, 200) });
  }
  return rows;
}

function cleanProfile(p) {
  if (!plain(p)) return null;
  const out = {};
  for (const k of FIELDS) out[k] = String(p[k] ?? '').slice(0, 100);
  out.hpd = p.hpd > 0 && p.hpd <= 24 ? +p.hpd : 8;
  return out;
}

export default guard(async (req, res) => {
  if (!signedIn(req)) return res.status(401).json({ error: 'Sign in first.' });

  if (req.method === 'GET') {
    const rows = await query("SELECT to_char(day, 'YYYY-MM-DD') AS day, status, hours::float8 AS hours, remarks FROM attendance_days ORDER BY day");
    const [p] = await query('SELECT data FROM attendance_profile WHERE id = 1');
    return res.status(200).json({ days: Object.fromEntries(rows.map(r => [r.day, { s: r.status, h: r.hours, r: r.remarks }])), profile: p?.data || {} });
  }

  if (req.method === 'PUT' && isJson(req)) {
    const days = cleanDays(req.body?.days ?? {});
    const profile = req.body?.profile === undefined ? undefined : cleanProfile(req.body.profile);
    if (!days || profile === null) return res.status(400).json({ error: 'That entry isn’t valid.' });
    // One statement, so an import saves completely or not at all.
    await query(`WITH i AS (SELECT * FROM jsonb_to_recordset($1::jsonb) AS x(day date, status text, hours numeric, remarks text)),
      gone AS (DELETE FROM attendance_days d USING i WHERE d.day = i.day AND i.status IS NULL),
      saved AS (INSERT INTO attendance_days (day, status, hours, remarks) SELECT day, status, hours, remarks FROM i WHERE status IS NOT NULL
        ON CONFLICT (day) DO UPDATE SET status = excluded.status, hours = excluded.hours, remarks = excluded.remarks),
      prof AS (INSERT INTO attendance_profile (id, data) SELECT 1, $2::jsonb WHERE $2::text IS NOT NULL
        ON CONFLICT (id) DO UPDATE SET data = excluded.data)
      SELECT 1`, [JSON.stringify(days), profile ? JSON.stringify(profile) : null]);
    return res.status(200).json({ ok: true });
  }
  res.status(405).json({ error: 'Not allowed.' });
});
