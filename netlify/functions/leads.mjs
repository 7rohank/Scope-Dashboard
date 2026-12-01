// Public lead data: anonymised rows (no names, phone numbers or call notes).
// Netlify's CDN keeps each answer for 30 seconds, so the sheet is read at most
// about twice a minute however many people have the dashboard open.
import { cleanRows, fetchSheetCsv, json } from '../lib/leads.mjs';

export default async () => {
  try {
    const rows = cleanRows(await fetchSheetCsv());
    return json({ updated: new Date().toISOString(), count: rows.length, rows }, 200, {
      'cache-control': 'public, max-age=0, must-revalidate',
      'netlify-cdn-cache-control': 'public, durable, max-age=30, stale-while-revalidate=60',
    });
  } catch (err) {
    return json({ error: err.message }, 502, { 'cache-control': 'no-store' });
  }
};

export const config = { path: '/api/leads' };
