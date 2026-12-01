// Admin lead data: the same rows plus name, phone number and every call remark.
// Answers only when the request carries the admin password (header x-admin-key),
// which is set as the ADMIN_PASSWORD environment variable in Netlify.
import { createHash, timingSafeEqual } from 'node:crypto';
import { cleanRows, fetchSheetCsv, json } from '../lib/leads.mjs';

const digest = (s) => createHash('sha256').update(String(s)).digest();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export default async (req) => {
  const noStore = { 'cache-control': 'no-store, private' };
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return json({ error: 'Admin access is not set up yet: add ADMIN_PASSWORD in Netlify.' }, 503, noStore);

  const given = req.headers.get('x-admin-key') || '';
  if (!given || !timingSafeEqual(digest(given), digest(expected))) {
    await sleep(600); // slow down guessing
    return json({ error: 'Wrong password' }, 401, noStore);
  }

  try {
    const rows = cleanRows(await fetchSheetCsv(), { admin: true });
    return json({ updated: new Date().toISOString(), count: rows.length, rows }, 200, noStore);
  } catch (err) {
    return json({ error: err.message }, 502, noStore);
  }
};

export const config = { path: '/api/admin-leads' };
