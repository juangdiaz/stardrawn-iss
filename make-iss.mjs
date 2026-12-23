// Turns NASA's published ISS trajectory (public data, about 15 days ahead) into iss.json for Stardrawn's real-sky view.
//   node make-iss.mjs [local copy of NASA's file]
// Output: { v, t0 (Unix seconds), step (seconds), p: [x, y, z, x, y, z, ...] } in whole km, Earth-centred, J2000 axes.
import { readFileSync, writeFileSync } from 'node:fs';
const URL_ = 'https://nasa-public-data.s3.amazonaws.com/iss-coords/current/ISS_OEM/ISS.OEM_J2K_EPH.txt', STEP = 240, DAYS = 10;
let text;
if (process.argv[2]) text = readFileSync(process.argv[2], 'utf8');
else { const r = await fetch(URL_); if (!r.ok) throw new Error('NASA answered ' + r.status); text = await r.text(); }
if (!/REF_FRAME\s*=\s*EME2000/.test(text) || !/TIME_SYSTEM\s*=\s*UTC/.test(text)) throw new Error('NASA changed the format');
const rows = [];
for (const l of text.split('\n')) { const m = l.trim().split(/\s+/); if (m.length === 7 && /^\d{4}-\d\d-\d\dT/.test(m[0])) { const t = Date.parse(m[0] + 'Z') / 1000, v = m.slice(1).map(Number); if (v.every(Number.isFinite) && (!rows.length || t > rows[rows.length - 1].t)) rows.push({ t, v }); } }
const now = Date.now() / 1000, t0 = Math.max(Math.ceil(rows[0].t / STEP), Math.floor(now / STEP) - 90) * STEP, end = Math.min(rows.at(-1).t, now + DAYS * 86400), p = [];
let i = 0;
for (let t = t0; t <= end; t += STEP) {
  while (i < rows.length - 2 && rows[i + 1].t < t) i++;
  const a = rows[i], b = rows[i + 1], h = b.t - a.t, s = (t - a.t) / h; if (h > 600) throw new Error('gap in the data');
  for (let k = 0; k < 3; k++) p.push(Math.round((1 + 2 * s) * (1 - s) ** 2 * a.v[k] + s * (1 - s) ** 2 * h * a.v[k + 3] + s * s * (3 - 2 * s) * b.v[k] + s * s * (s - 1) * h * b.v[k + 3]));
}
const n = p.length / 3; if (n < 360) throw new Error('less than a day of data left');
for (let k = 0; k < n; k++) { const r = Math.hypot(p[k * 3], p[k * 3 + 1], p[k * 3 + 2]); if (r < 6600 || r > 6950) throw new Error('not an ISS orbit: ' + r); }
writeFileSync('iss.json', JSON.stringify({ v: 1, t0, step: STEP, p }));
console.log(n, 'points,', (n * STEP / 86400).toFixed(1), 'days from', new Date(t0 * 1000).toISOString());
