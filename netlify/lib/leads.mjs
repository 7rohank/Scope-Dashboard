// Reads Sheet 2 of the lead sheet live and turns it into dashboard rows.
// The sheet id and tab id come from environment variables so they never sit in this public repo:
//   SHEET_ID   the long id in the sheet's URL (/spreadsheets/d/<SHEET_ID>/edit)
//   SHEET_GID  the tab id of Sheet 2 (the number after gid= in its URL)
// The sheet must be shared as "Anyone with the link can view".

const QUAL = {
  'be_/_btech_–_cs_/_it': 'BE/BTech – CS/IT',
  'bca_/_mca_/_bsc_it': 'BCA/MCA/BSc IT',
  'be_/_btech_–_other_branch': 'BE/BTech – Other branch',
  'final-year_engineering_student': 'Final-year engineering',
  'other_': 'Other',
};
const OFFLINE = { yes: 'Yes', need_more_details: 'Needs more details' };
const PLATFORM = { ig: 'Instagram', fb: 'Facebook' };

const NO_ANSWER = /cnr|not received|not receiving|not connected|out of service|not available|availableon/i;
const DECLINED = /declin|decliend/i;
const BUSY = /busy/i;
const NOT_JOINED = /not joined/i;
const NOT_INTERESTED = /not (so )?interested|rudely|got selected/i;
const MEETING = /meeting|visit|schedul/i;
const TEST = /test lead/i;

/** Parse CSV text (quoted fields, doubled quotes, newlines inside quotes). */
export function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

function city(raw) {
  const c = (raw || '').trim(), low = c.toLowerCase();
  if (low.startsWith('nashik') || low === 'nasik') return 'Nashik';
  if (low === 'aurangabad' || low === 'chhatrapati sambhajinagar') return 'Chh. Sambhajinagar';
  if (low === 'shindkheda' || low === 'sindkheda') return 'Shindkheda';
  if (low.includes('haveri')) return 'Haveri';
  return c ? c.toLowerCase().replace(/\b\w/g, (m) => m.toUpperCase()) : 'Unknown';
}
const title = (s) => s.toLowerCase().replace(/\b\w/g, (m) => m.toUpperCase());

export function outcome(remark) {
  if (!remark) return 'Not called yet';
  if (TEST.test(remark)) return 'Test lead';
  if (NOT_INTERESTED.test(remark)) return 'Not interested';
  if (NOT_JOINED.test(remark)) return 'Missed meeting';
  if (DECLINED.test(remark)) return 'Call declined';
  if (BUSY.test(remark)) return 'Line busy';
  if (NO_ANSWER.test(remark)) return 'No answer';
  if (MEETING.test(remark)) return 'Meeting / visit planned';
  return 'Spoke to lead';
}
const isConversation = (r) => ['Not interested', 'Meeting / visit planned', 'Spoke to lead'].includes(outcome(r));

/** Convert an ISO time with offset to IST date / time / hour. */
function toIst(iso) {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  const d = new Date(t + 330 * 60000); // UTC+5:30
  const p = (n) => String(n).padStart(2, '0');
  return { date: `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`, time: `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`, hour: d.getUTCHours(), ts: t };
}

/** Turn the raw CSV into rows. `admin` adds name, phone and the call remarks. */
export function cleanRows(csvText, { admin = false } = {}) {
  const table = parseCsv(csvText);
  const header = (table.shift() || []).map((h) => h.trim());
  const col = (name) => header.indexOf(name);
  const remarkIdx = header.map((h, i) => (h.startsWith('Call Remark') ? i : -1)).filter((i) => i >= 0);
  const get = (cells, name) => { const i = col(name); return i >= 0 ? (cells[i] || '').trim() : ''; };

  const out = [];
  for (const cells of table) {
    const ist = toIst(get(cells, 'created_time'));
    if (!ist) continue;
    const remarks = remarkIdx.map((i) => (cells[i] || '').trim()).filter(Boolean);
    const sub = get(cells, 'Sub status').replace('Intrested', 'Interested') || 'Not updated';
    const row = {
      ts: ist.ts, date: ist.date, time: ist.time, hour: ist.hour,
      campaign: get(cells, 'campaign_name'), adset: get(cells, 'adset_name'),
      ad: get(cells, 'ad_name').replace(/\s+/g, ' '), form: get(cells, 'form_name'),
      platform: PLATFORM[get(cells, 'platform')] || get(cells, 'platform') || 'Unknown',
      qualification: QUAL[get(cells, 'what_is_your_educational_qualification?')] || get(cells, 'what_is_your_educational_qualification?') || 'Unknown',
      offline: OFFLINE[get(cells, 'can_you_attend_offline_training_in_nashik?')] || get(cells, 'can_you_attend_offline_training_in_nashik?') || 'Unknown',
      city: city(get(cells, 'city')),
      bde: title(get(cells, 'Handled by')) || 'Unassigned',
      status: get(cells, 'Status') || 'Not updated',
      sub_status: sub,
      calls: remarks.length,
      reached: remarks.some(isConversation),
      meeting: sub === 'Meeting Scheduled' || sub === 'Meeting Done',
      meeting_done: sub === 'Meeting Done',
      last_outcome: outcome(remarks[remarks.length - 1] || ''),
    };
    if (admin) {
      row.name = get(cells, 'full_name');
      row.phone = get(cells, 'phone_number').replace(/^p:/, '');
      row.remarks = remarks;
    }
    out.push(row);
  }
  out.sort((a, b) => a.ts - b.ts);
  out.forEach((r, i) => { r.no = i + 1; delete r.ts; });
  return out;
}

/** Fetch Sheet 2 as CSV, live. */
export async function fetchSheetCsv() {
  const id = process.env.SHEET_ID, gid = process.env.SHEET_GID || '0';
  if (!id) throw new Error('SHEET_ID is not set');
  const url = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(id)}/export?format=csv&gid=${encodeURIComponent(gid)}`;
  const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(9000) });
  const type = res.headers.get('content-type') || '';
  if (!res.ok || !type.includes('text/csv')) throw new Error(`Sheet could not be read (HTTP ${res.status}). Is it shared as "Anyone with the link"?`);
  return res.text();
}

export const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...headers } });
