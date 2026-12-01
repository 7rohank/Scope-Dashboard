/* Scope · Lead dashboard
 * Reads window.LEADS (data/leads.js, made by scripts/clean_leads.py) and draws every tab.
 * Every number is worked out here from the lead rows, so refreshing data/leads.js refreshes the page.
 */
(() => {
  'use strict';
  const ALL = Array.isArray(window.LEADS) ? window.LEADS : [];
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const state = { date: '', platform: '', bde: '', tab: 'overview', tStatus: '', tSearch: '', sort: { k: 'no', dir: -1 } };
  const STATUS = ['Warm', 'Cold', 'Junk', 'Not updated'];
  const SC = { Warm: '#10b981', Cold: '#3b82f6', Junk: '#f43f5e', 'Not updated': '#94a3b8' };
  const BDE_C = ['#6366f1', '#22d3ee', '#f59e0b', '#ec4899', '#8b5cf6'];
  const OUTCOME_C = { 'Meeting / visit planned': '#10b981', 'Spoke to lead': '#22d3ee', 'No answer': '#94a3b8', 'Call declined': '#f59e0b', 'Line busy': '#a78bfa', 'Missed meeting': '#fb923c', 'Not interested': '#f43f5e', 'Test lead': '#64748b', 'Not called yet': '#475569' };
  const TITLES = { overview: 'Overview', campaign: 'Campaign performance', sales: 'Sales team', audience: 'Audience', tracker: 'Lead tracker' };

  const ICON = {
    users: '<path d="M16 19a4 4 0 0 0-8 0"/><circle cx="12" cy="9" r="3.5"/><path d="M20 18a3.5 3.5 0 0 0-3-3.4M4 18a3.5 3.5 0 0 1 3-3.4"/>',
    flame: '<path d="M12 21a6 6 0 0 0 6-6c0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-4-2 2-3 5-3 8a6 6 0 0 0 6 6z"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    check: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.5 2.5L16 9.5"/>',
    phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
    x: '<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    insta: '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r=".6"/>',
    pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    cap: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    alert: '<path d="M12 3l9.5 17h-19z"/><path d="M12 10v4M12 17v.01"/>',
    trend: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  };
  const svg = (k) => `<svg viewBox="0 0 24 24">${ICON[k] || ''}</svg>`;

  // ---------- helpers ----------
  const pct = (a, n) => (n ? Math.round((1000 * a) / n) / 10 : 0);
  const fmtN = (v) => Number(v).toLocaleString('en-IN');
  const dShort = (s) => new Date(s + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const dLong = (s) => new Date(s + 'T00:00:00Z').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  const hr = (h) => `${h % 12 || 12} ${h % 24 < 12 ? 'AM' : 'PM'}`;
  const hrShort = (h) => `${h % 12 || 12}${h % 24 < 12 ? 'a' : 'p'}`;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const initials = (n) => n.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  const bdeColor = (name) => { const names = [...new Set(ALL.map((r) => r.bde))].filter((b) => b !== 'Unassigned').sort(); const i = names.indexOf(name); return i < 0 ? '#64748b' : BDE_C[i % BDE_C.length]; };
  const groupBy = (rows, key) => { const m = new Map(); rows.forEach((r) => { const k = typeof key === 'function' ? key(r) : r[key]; if (!m.has(k)) m.set(k, []); m.get(k).push(r); }); return m; };
  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  const statusClass = (s) => (s === 'Not updated' ? 'nu' : s);

  const filtered = () => ALL.filter((r) => (!state.date || r.date === state.date) && (!state.platform || r.platform === state.platform) && (!state.bde || r.bde === state.bde));

  function summarize(rows) {
    const n = rows.length;
    const c = (f) => rows.filter(f).length;
    const warm = c((r) => r.status === 'Warm');
    const junk = c((r) => r.status === 'Junk');
    const meetings = c((r) => r.meeting);
    const done = c((r) => r.meeting_done);
    const reached = c((r) => r.reached);
    const calls = rows.reduce((s, r) => s + (+r.calls || 0), 0);
    const dates = [...new Set(rows.map((r) => r.date))].sort();
    return {
      n, warm, junk, meetings, done, reached, calls,
      cold: c((r) => r.status === 'Cold'),
      nu: c((r) => r.status === 'Not updated'),
      unassigned: c((r) => r.bde === 'Unassigned'),
      followUp: c((r) => r.sub_status === 'Call Back' || r.sub_status === 'Attempted'),
      ig: c((r) => r.platform === 'Instagram'),
      nashik: c((r) => r.city === 'Nashik'),
      offlineYes: c((r) => r.offline === 'Yes'),
      dates, days: dates.length,
      warmRate: pct(warm, n), junkRate: pct(junk, n), meetRate: pct(meetings, n), reachRate: pct(reached, n),
      perDay: dates.length ? Math.round((10 * n) / dates.length) / 10 : 0,
      perLead: n ? Math.round((10 * calls) / n) / 10 : 0,
    };
  }
  const daily = (rows) => {
    const days = [...new Set(ALL.map((r) => r.date))].sort().filter((d) => !state.date || d === state.date);
    const m = groupBy(rows, 'date');
    return days.map((d) => { const g = m.get(d) || []; return { date: d, n: g.length, warm: g.filter((r) => r.status === 'Warm').length, meetings: g.filter((r) => r.meeting).length, byStatus: STATUS.map((s) => g.filter((r) => r.status === s).length) }; });
  };

  // ---------- count-up ----------
  function countUp(el, to, fmt = fmtN, suffix = '') {
    if (reduceMotion || !isFinite(to)) { el.textContent = fmt(to) + suffix; return; }
    const dec = String(to).includes('.') ? 1 : 0;
    const t0 = performance.now(), dur = 750;
    const step = (t) => { const p = Math.min(1, (t - t0) / dur); const e = 1 - Math.pow(1 - p, 3); const v = to * e; el.textContent = (dec ? v.toFixed(1) : fmt(Math.round(v))) + suffix; if (p < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }

  // ---------- KPI cards ----------
  function sparkSvg(values, color) {
    if (!values || values.length < 2) return '';
    const max = Math.max(...values, 1), w = 100, h = 30;
    const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - (v / max) * (h - 4) - 2]);
    const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    const id = 'sg' + Math.random().toString(36).slice(2, 8);
    return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".35"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs><path d="${line} L${w} ${h} L0 ${h}Z" fill="url(#${id})" stroke="none"/><path d="${line}" stroke="${color}" stroke-width="1.8" fill="none" vector-effect="non-scaling-stroke"/></svg>`;
  }
  function kpis(target, items) {
    const el = $(target);
    el.className = `kpis cols-${items.length}`;
    el.innerHTML = items.map((k, i) => `
      <div class="kpi" style="--accent:${k.accent};animation-delay:${i * 50}ms">
        <div class="kpi-top"><span class="kpi-label">${esc(k.label)}</span><span class="kpi-icon">${svg(k.icon)}</span></div>
        <div class="kpi-value${k.text != null ? ' text' : ''}" data-v="${k.value}" data-suffix="${k.suffix || ''}" data-text="${k.text != null ? esc(k.text) : ''}">${k.text != null ? esc(k.text) : '0'}</div>
        <div class="kpi-sub">${k.chip != null ? `<span class="chip">${esc(k.chip)}</span>` : ''}<span>${esc(k.sub || '')}</span></div>
        ${k.spark ? `<div class="spark">${sparkSvg(k.spark, k.accent)}</div>` : ''}
      </div>`).join('');
    $$('.kpi-value', el).forEach((v) => { if (!v.dataset.text) countUp(v, +v.dataset.v, fmtN, v.dataset.suffix); });
  }

  // ---------- charts ----------
  const charts = {};
  function chart(id, config) {
    if (charts[id]) charts[id].destroy();
    const cv = document.getElementById(id);
    if (!cv || !window.Chart) return null;
    charts[id] = new Chart(cv, config);
    return charts[id];
  }
  function chartDefaults() {
    if (!window.Chart) return;
    const d = Chart.defaults;
    d.font.family = css('--font') || 'sans-serif';
    d.font.size = 12;
    d.color = css('--fg-2');
    d.borderColor = css('--grid');
    d.maintainAspectRatio = false;
    d.animation.duration = reduceMotion ? 0 : 700;
    d.plugins.legend.display = false;
    Object.assign(d.plugins.tooltip, {
      backgroundColor: css('--panel-solid'), titleColor: css('--fg'), bodyColor: css('--fg-2'),
      borderColor: css('--border-strong'), borderWidth: 1, padding: 10, cornerRadius: 10,
      titleFont: { weight: '700' }, boxPadding: 4, usePointStyle: true,
    });
  }
  const gridScale = (extra = {}) => ({ grid: { color: css('--grid'), drawTicks: false }, border: { display: false }, ticks: { padding: 8, color: css('--fg-3') }, ...extra });
  const noGrid = (extra = {}) => ({ grid: { display: false }, border: { display: false }, ticks: { color: css('--fg-3') }, ...extra });
  const vGrad = (c1, c2) => (ctx) => { const { chart: ch } = ctx; const a = ch.chartArea; if (!a) return c1; const g = ch.ctx.createLinearGradient(0, a.top, 0, a.bottom); g.addColorStop(0, c1); g.addColorStop(1, c2); return g; };
  const hGrad = (c1, c2) => (ctx) => { const { chart: ch } = ctx; const a = ch.chartArea; if (!a) return c1; const g = ch.ctx.createLinearGradient(a.left, 0, a.right, 0); g.addColorStop(0, c1); g.addColorStop(1, c2); return g; };

  function legend(target, rows, total) {
    $(target).innerHTML = rows.map((r) => `<li><span class="sw" style="background:${r.color}"></span><span>${esc(r.label)}</span><span class="v">${fmtN(r.value)}</span><span class="p">${pct(r.value, total)}%</span></li>`).join('');
  }

  // ---------- pages ----------
  function renderLede(s) {
    const range = s.dates.length ? (s.dates.length === 1 ? dLong(s.dates[0]) : `${dShort(s.dates[0])} – ${dShort(s.dates[s.dates.length - 1])}`) : 'the selected period';
    const scope = [state.platform, state.bde].filter(Boolean).join(' · ');
    $('#lede').innerHTML = s.n
      ? `<b>${fmtN(s.n)}</b> leads${scope ? ` (${esc(scope)})` : ''} between <b>${esc(range)}</b>. <b>${s.warmRate}%</b> are warm, <b>${fmtN(s.meetings)}</b> meetings are booked and <b>${fmtN(s.nu)}</b> leads still need a status.`
      : 'No leads match these filters.';
  }

  function renderOverview(rows, s) {
    const d = daily(rows);
    kpis('#kpis', [
      { label: 'Total leads', value: s.n, icon: 'users', accent: '#6366f1', chip: `${s.perDay}/day`, sub: `over ${s.days} day${s.days === 1 ? '' : 's'}`, spark: d.map((x) => x.n) },
      { label: 'Warm leads', value: s.warm, icon: 'flame', accent: '#10b981', chip: `${s.warmRate}%`, sub: 'of all leads', spark: d.map((x) => x.warm) },
      { label: 'Meetings booked', value: s.meetings, icon: 'calendar', accent: '#8b5cf6', chip: `${s.meetRate}%`, sub: 'of all leads', spark: d.map((x) => x.meetings) },
      { label: 'Meetings done', value: s.done, icon: 'check', accent: '#22d3ee', chip: `${pct(s.done, s.meetings)}%`, sub: 'of booked meetings' },
      { label: 'Reached on call', value: s.reached, icon: 'phone', accent: '#3b82f6', chip: `${s.reachRate}%`, sub: 'real conversation' },
      { label: 'Junk leads', value: s.junk, icon: 'x', accent: '#f43f5e', chip: `${s.junkRate}%`, sub: 'of all leads' },
    ]);

    chart('ch-daily', {
      data: {
        labels: d.map((x) => dLong(x.date)),
        datasets: [
          { type: 'bar', label: 'Leads', data: d.map((x) => x.n), backgroundColor: vGrad('rgba(99,102,241,.95)', 'rgba(139,92,246,.35)'), borderRadius: 10, borderSkipped: false, maxBarThickness: 46, order: 2 },
          { type: 'line', label: 'Warm', data: d.map((x) => x.warm), borderColor: '#10b981', backgroundColor: '#10b981', pointRadius: 4, pointHoverRadius: 6, pointBorderWidth: 2, pointBorderColor: css('--panel-solid'), borderWidth: 2.5, tension: 0, order: 1 },
        ],
      },
      options: { interaction: { mode: 'index', intersect: false }, scales: { x: noGrid(), y: gridScale({ beginAtZero: true, ticks: { precision: 0, padding: 8, color: css('--fg-3') } }) },
        plugins: { legend: { display: true, align: 'end', labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 8, padding: 16 } }, tooltip: { callbacks: { afterBody: (it) => { const x = d[it[0].dataIndex]; return x ? `Meetings booked: ${x.meetings}` : ''; } } } } },
    });

    const st = STATUS.map((k) => ({ label: k, value: rows.filter((r) => r.status === k).length, color: SC[k] })).filter((x) => x.value);
    $('#donut-total').textContent = fmtN(s.n);
    legend('#lg-status', st, s.n);
    chart('ch-status', { type: 'doughnut', data: { labels: st.map((x) => x.label), datasets: [{ data: st.map((x) => x.value), backgroundColor: st.map((x) => x.color), borderWidth: 0, spacing: 3, borderRadius: 6, hoverOffset: 6 }] }, options: { cutout: '74%', plugins: { tooltip: { callbacks: { label: (c) => ` ${c.label}: ${c.raw} (${pct(c.raw, s.n)}%)` } } } } });

    const steps = [
      ['Leads received', s.n], ['Assigned to a BDE', s.n - s.unassigned], ['Called at least once', rows.filter((r) => r.calls > 0).length],
      ['Reached (conversation)', s.reached], ['Warm', s.warm], ['Meeting booked', s.meetings], ['Meeting done', s.done],
    ];
    $('#funnel').innerHTML = steps.map(([label, v], i) => `<div class="f-row"><span class="f-label" title="${esc(label)}">${esc(label)}</span><span class="f-track"><span class="f-bar ${i >= 4 ? 'good' : ''}" style="width:0%" data-w="${pct(v, s.n)}"></span></span><span class="f-val">${fmtN(v)}<small>${pct(v, s.n)}%</small></span></div>`).join('');
    requestAnimationFrame(() => $$('#funnel .f-bar').forEach((b) => { b.style.width = Math.max(b.dataset.w, 0.6) + '%'; }));

    // Highlights
    const ins = [];
    if (s.n) {
      ins.push(['insta', '#ec4899', `Instagram brings <b>${pct(s.ig, s.n)}%</b> of leads${s.ig < s.n ? `; Facebook brings the other ${fmtN(s.n - s.ig)}` : ''}.`]);
      ins.push(['pin', '#22d3ee', `<b>${pct(s.nashik, s.n)}%</b> of leads are from Nashik city — the rest would travel for offline training.`]);
      const hours = [...groupBy(rows, 'hour')].map(([h, g]) => ({ h: +h, n: g.length })).sort((a, b) => b.n - a.n);
      if (hours[0]) ins.push(['clock', '#8b5cf6', `Busiest hour: <b>${hr(hours[0].h)} – ${hr(hours[0].h + 1)}</b> IST with ${hours[0].n} leads. Call new leads in this window.`]);
      const q = [...groupBy(rows, 'qualification')].map(([k, g]) => ({ k, n: g.length, w: g.filter((r) => r.status === 'Warm').length })).filter((x) => x.n >= 5).sort((a, b) => b.w / b.n - a.w / a.n)[0];
      if (q) ins.push(['cap', '#10b981', `<b>${esc(q.k)}</b> leads convert best: <b>${pct(q.w, q.n)}%</b> warm (${q.w} of ${q.n}).`]);
      const b = [...groupBy(rows.filter((r) => r.bde !== 'Unassigned'), 'bde')].map(([k, g]) => ({ k, m: g.filter((r) => r.meeting).length })).sort((a, b2) => b2.m - a.m)[0];
      if (b && b.m) ins.push(['star', '#f59e0b', `<b>${esc(b.k)}</b> has booked the most meetings (${b.m}).`]);
      if (s.meetings) ins.push(['alert', '#f43f5e', `Only <b>${fmtN(s.done)} of ${fmtN(s.meetings)}</b> booked meetings have happened. Confirm visits the day before to lift show-ups.`]);
    }
    $('#insights').innerHTML = ins.map(([ic, col, html]) => `<li style="--accent:${col}"><span class="ic">${svg(ic)}</span><span>${html}</span></li>`).join('') || '<li>No leads match these filters.</li>';

    const oc = [...groupBy(rows, 'last_outcome')].map(([k, g]) => ({ k, n: g.length })).sort((a, b) => b.n - a.n);
    chart('ch-outcome', { type: 'bar', data: { labels: oc.map((x) => x.k), datasets: [{ data: oc.map((x) => x.n), backgroundColor: oc.map((x) => OUTCOME_C[x.k] || '#64748b'), borderRadius: 8, borderSkipped: false, maxBarThickness: 22 }] },
      options: { indexAxis: 'y', scales: { x: gridScale({ beginAtZero: true, ticks: { precision: 0, color: css('--fg-3') } }), y: noGrid({ ticks: { color: css('--fg-2') } }) }, plugins: { tooltip: { callbacks: { label: (c) => ` ${c.raw} leads (${pct(c.raw, s.n)}%)` } } } } });
  }

  function renderCampaign(rows, s) {
    const hours = Array.from({ length: 24 }, (_, h) => ({ h, n: rows.filter((r) => +r.hour === h).length, w: rows.filter((r) => +r.hour === h && r.status === 'Warm').length }));
    const peak = hours.reduce((a, b) => (b.n > a.n ? b : a), hours[0]);
    kpis('#kpis-campaign', [
      { label: 'Leads per day', value: s.perDay, icon: 'trend', accent: '#6366f1', sub: `${fmtN(s.n)} leads over ${s.days} days` },
      { label: 'Instagram share', value: pct(s.ig, s.n), suffix: '%', icon: 'insta', accent: '#ec4899', sub: `${fmtN(s.ig)} of ${fmtN(s.n)} leads` },
      { label: 'Warm rate', value: s.warmRate, suffix: '%', icon: 'flame', accent: '#10b981', sub: 'lead quality' },
      { label: 'Junk rate', value: s.junkRate, suffix: '%', icon: 'x', accent: '#f43f5e', sub: 'wrong, test or not interested' },
      { label: 'Peak hour (IST)', text: peak && peak.n ? `${hrShort(peak.h)}–${hrShort(peak.h + 1)}` : '—', icon: 'clock', accent: '#8b5cf6', sub: peak && peak.n ? `${peak.n} leads in that hour` : '' },
    ]);

    const ads = [...groupBy(rows, (r) => [r.campaign, r.adset, r.ad, r.form].join('|'))].map(([k, g]) => { const [campaign, adset, ad, form] = k.split('|'); const w = g.filter((r) => r.status === 'Warm').length, m = g.filter((r) => r.meeting).length; return { campaign, adset, ad, form, n: g.length, w, m, j: g.filter((r) => r.status === 'Junk').length }; }).sort((a, b) => b.n - a.n);
    $('#tb-creative tbody').innerHTML = ads.map((a) => `<tr><td><b>${esc(a.campaign)}</b></td><td>${esc(a.adset)}</td><td>${esc(a.ad)}</td><td class="muted">${esc(a.form)}</td><td class="num"><b>${fmtN(a.n)}</b></td><td class="num">${a.w}</td><td class="num"><span class="bar-cell"><span style="width:${Math.round(pct(a.w, a.n) * 0.6)}px"></span>${pct(a.w, a.n)}%</span></td><td class="num">${a.m}</td><td class="num">${pct(a.m, a.n)}%</td><td class="num">${a.j}</td></tr>`).join('') || '<tr><td colspan="10" class="muted">No leads match these filters.</td></tr>';

    chart('ch-hour', { type: 'bar', data: { labels: hours.map((x) => hrShort(x.h)), datasets: [{ label: 'Leads', data: hours.map((x) => x.n), backgroundColor: hours.map((x) => (x.h === peak.h && x.n ? '#22d3ee' : 'rgba(99,102,241,.75)')), borderRadius: 6, borderSkipped: false }] },
      options: { scales: { x: noGrid({ ticks: { color: css('--fg-3'), autoSkip: true, maxRotation: 0 } }), y: gridScale({ beginAtZero: true, ticks: { precision: 0, color: css('--fg-3') } }) }, plugins: { tooltip: { callbacks: { title: (it) => `${hr(hours[it[0].dataIndex].h)} – ${hr(hours[it[0].dataIndex].h + 1)} IST`, label: (c) => ` ${c.raw} leads · ${hours[c.dataIndex].w} warm` } } } } });

    const pf = [...groupBy(rows, 'platform')].map(([k, g], i) => ({ label: k, value: g.length, color: k === 'Instagram' ? '#ec4899' : k === 'Facebook' ? '#3b82f6' : BDE_C[i] })).sort((a, b) => b.value - a.value);
    legend('#lg-platform', pf, s.n);
    chart('ch-platform', { type: 'doughnut', data: { labels: pf.map((x) => x.label), datasets: [{ data: pf.map((x) => x.value), backgroundColor: pf.map((x) => x.color), borderWidth: 0, spacing: 3, borderRadius: 6 }] }, options: { cutout: '70%', plugins: { tooltip: { callbacks: { label: (c) => ` ${c.label}: ${c.raw} (${pct(c.raw, s.n)}%)` } } } } });

    const d = daily(rows);
    chart('ch-quality-day', { type: 'bar', data: { labels: d.map((x) => dLong(x.date)), datasets: STATUS.map((st, i) => ({ label: st, data: d.map((x) => x.byStatus[i]), backgroundColor: SC[st], borderRadius: 4, borderSkipped: false, maxBarThickness: 46 })) },
      options: { interaction: { mode: 'index', intersect: false }, scales: { x: noGrid({ stacked: true }), y: gridScale({ stacked: true, beginAtZero: true, ticks: { precision: 0, color: css('--fg-3') } }) }, plugins: { legend: { display: true, align: 'end', labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 8, padding: 16 } } } } });
  }

  function ring(value, color, label) {
    const r = 26, C = 2 * Math.PI * r, off = C * (1 - Math.min(100, value) / 100);
    return `<div class="ring"><div class="ring-wrap"><svg viewBox="0 0 64 64"><circle class="bgc" cx="32" cy="32" r="${r}"/><circle class="fgc" cx="32" cy="32" r="${r}" stroke="${color}" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${reduceMotion ? off.toFixed(1) : C.toFixed(1)}" data-off="${off.toFixed(1)}"/></svg><span class="ring-val">${value}%</span></div>${esc(label)}</div>`;
  }

  function renderSales(rows, s) {
    kpis('#kpis-sales', [
      { label: 'Calls logged', value: s.calls, icon: 'phone', accent: '#6366f1', chip: `${s.perLead}/lead`, sub: 'from call remarks' },
      { label: 'Reach rate', value: s.reachRate, suffix: '%', icon: 'target', accent: '#3b82f6', sub: `${fmtN(s.reached)} leads spoken to` },
      { label: 'Pending follow-up', value: s.followUp, icon: 'bolt', accent: '#f59e0b', sub: 'call back / attempted' },
      { label: 'No status yet', value: s.nu, icon: 'alert', accent: '#f43f5e', chip: `${s.unassigned} unassigned`, sub: 'need an update' },
    ]);

    const bdes = [...groupBy(rows, 'bde')].map(([k, g]) => { const t = summarize(g); return { k, ...t }; }).sort((a, b) => (a.k === 'Unassigned') - (b.k === 'Unassigned') || b.n - a.n);
    $('#bde-cards').innerHTML = bdes.filter((b) => b.k !== 'Unassigned').map((b) => `
      <div class="bde">
        <div class="bde-top"><span class="avatar" style="background:linear-gradient(135deg, ${bdeColor(b.k)}, ${bdeColor(b.k)}99)">${esc(initials(b.k))}</span><div><div class="bde-name">${esc(b.k)}</div><div class="bde-role">Business Development Executive</div></div><div class="bde-lead"><b>${fmtN(b.n)}</b><span>leads (${pct(b.n, s.n)}%)</span></div></div>
        <div class="rings">${ring(b.reachRate, '#3b82f6', 'Reached')}${ring(b.warmRate, '#10b981', 'Warm')}${ring(b.meetRate, '#8b5cf6', 'Meeting booked')}</div>
        <div class="bde-stats"><div><b>${fmtN(b.calls)}</b><span>Calls</span></div><div><b>${b.perLead}</b><span>Calls / lead</span></div><div><b>${b.meetings}</b><span>Meetings</span></div><div><b>${b.nu}</b><span>No status</span></div></div>
      </div>`).join('') || '<div class="card muted">No BDE has leads in this filter.</div>';
    requestAnimationFrame(() => requestAnimationFrame(() => $$('#bde-cards .fgc').forEach((c) => { c.style.strokeDashoffset = c.dataset.off; })));

    const named = bdes.filter((b) => b.k !== 'Unassigned');
    chart('ch-bde', { type: 'bar', data: { labels: named.map((b) => b.k), datasets: [
      { label: 'Leads', data: named.map((b) => b.n), backgroundColor: 'rgba(99,102,241,.85)' },
      { label: 'Reached', data: named.map((b) => b.reached), backgroundColor: '#3b82f6' },
      { label: 'Warm', data: named.map((b) => b.warm), backgroundColor: '#10b981' },
      { label: 'Meetings', data: named.map((b) => b.meetings), backgroundColor: '#8b5cf6' },
    ].map((x) => ({ ...x, borderRadius: 6, borderSkipped: false, maxBarThickness: 34 })) },
      options: { interaction: { mode: 'index', intersect: false }, scales: { x: noGrid({ ticks: { color: css('--fg-2'), font: { weight: '700' } } }), y: gridScale({ beginAtZero: true, ticks: { precision: 0, color: css('--fg-3') } }) }, plugins: { legend: { display: true, align: 'end', labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 8, padding: 14 } } } } });

    const subC = (k) => (['Meeting Scheduled', 'Meeting Done', 'Interested'].includes(k) ? '#10b981' : k === 'Not Interested' ? '#f43f5e' : k === 'Not updated' ? '#94a3b8' : k === 'Call Back' ? '#f59e0b' : '#6366f1');
    const sub = [...groupBy(rows, 'sub_status')].map(([k, g]) => ({ k, n: g.length })).sort((a, b) => b.n - a.n);
    chart('ch-sub', { type: 'bar', data: { labels: sub.map((x) => x.k), datasets: [{ data: sub.map((x) => x.n), backgroundColor: sub.map((x) => subC(x.k)), borderRadius: 8, borderSkipped: false, maxBarThickness: 24 }] },
      options: { indexAxis: 'y', scales: { x: gridScale({ beginAtZero: true, ticks: { precision: 0, color: css('--fg-3') } }), y: noGrid({ ticks: { color: css('--fg-2') } }) }, plugins: { tooltip: { callbacks: { label: (c) => ` ${c.raw} leads (${pct(c.raw, s.n)}%)` } } } } });

    const fu = rows.filter((r) => r.status !== 'Junk' && (['Call Back', 'Attempted', 'Not updated'].includes(r.sub_status) || r.status === 'Not updated')).sort((a, b) => (a.date + a.time < b.date + b.time ? -1 : 1));
    $('#fu-count').textContent = `${fu.length} leads`;
    $('#tb-followup tbody').innerHTML = fu.map((r) => `<tr><td class="muted">${r.no}</td><td>${dShort(r.date)} <span class="muted">${esc(r.time)}</span></td><td>${esc(r.city)}</td><td>${esc(r.qualification)}</td><td>${who(r.bde)}</td><td><span class="pill ${statusClass(r.status)}">${esc(r.status)}</span></td><td>${esc(r.sub_status)}</td><td class="num">${r.calls}</td><td class="muted">${esc(r.last_outcome)}</td></tr>`).join('') || '<tr><td colspan="9" class="muted">Nothing waiting — every lead has a next step.</td></tr>';
  }
  const who = (b) => `<span class="who"><i style="background:${bdeColor(b)}">${esc(b === 'Unassigned' ? '?' : initials(b))}</i>${esc(b)}</span>`;

  function splitRows(target, groups, total, color) {
    $(target).innerHTML = groups.map((g) => `<div class="split-row"><span class="split-name">${esc(g.label)}</span><span class="split-num">${fmtN(g.n)}<small>${pct(g.n, total)}%</small></span><span class="split-bar"><span style="width:0%;background:${g.color || color}" data-w="${pct(g.n, total)}"></span></span><span class="split-meta"><span>Warm <b>${g.w}</b> (${pct(g.w, g.n)}%)</span><span>Meetings <b>${g.m}</b> (${pct(g.m, g.n)}%)</span><span>Junk <b>${g.j}</b></span></span></div>`).join('') || '<p class="muted">No leads match these filters.</p>';
    requestAnimationFrame(() => $$(target + ' .split-bar span').forEach((b) => { b.style.width = b.dataset.w + '%'; }));
  }
  const grp = (rows, key) => [...groupBy(rows, key)].map(([label, g]) => ({ label, n: g.length, w: g.filter((r) => r.status === 'Warm').length, m: g.filter((r) => r.meeting).length, j: g.filter((r) => r.status === 'Junk').length })).sort((a, b) => b.n - a.n);

  function renderAudience(rows, s) {
    const q = grp(rows, 'qualification');
    const best = q.filter((x) => x.n >= 5).sort((a, b) => b.w / b.n - a.w / a.n)[0];
    const cities = grp(rows, 'city');
    kpis('#kpis-audience', [
      { label: 'Largest group', text: q[0] ? q[0].label : '—', icon: 'cap', accent: '#6366f1', sub: q[0] ? `${q[0].n} leads (${pct(q[0].n, s.n)}%)` : '' },
      { label: 'Best converting', text: best ? best.label : '—', icon: 'star', accent: '#10b981', sub: best ? `${pct(best.w, best.n)}% warm` : 'needs 5+ leads per group' },
      { label: 'Ready for offline', value: pct(s.offlineYes, s.n), suffix: '%', icon: 'check', accent: '#22d3ee', sub: `${fmtN(s.offlineYes)} said yes` },
      { label: 'From Nashik city', value: pct(s.nashik, s.n), suffix: '%', icon: 'pin', accent: '#f59e0b', sub: `${cities.length} cities in total` },
    ]);

    chart('ch-qual', { data: { labels: q.map((x) => x.label), datasets: [
      { type: 'bar', label: 'Leads', data: q.map((x) => x.n), backgroundColor: vGrad('rgba(99,102,241,.95)', 'rgba(34,211,238,.45)'), borderRadius: 10, borderSkipped: false, maxBarThickness: 54, yAxisID: 'y', order: 2 },
      { type: 'line', label: 'Warm %', data: q.map((x) => pct(x.w, x.n)), showLine: false, pointRadius: 7, pointHoverRadius: 9, pointBackgroundColor: '#10b981', pointBorderColor: css('--panel-solid'), pointBorderWidth: 2, yAxisID: 'y2', order: 1 },
    ] }, options: { interaction: { mode: 'index', intersect: false }, scales: { x: noGrid({ ticks: { color: css('--fg-2'), maxRotation: 0, autoSkip: false, callback: function (v) { const l = this.getLabelForValue(v); return l.length > 14 ? l.split(/ (?=[–/])| (?=\w+$)/) : l; } } }), y: gridScale({ beginAtZero: true, ticks: { precision: 0, color: css('--fg-3') } }), y2: { position: 'right', min: 0, max: 100, grid: { display: false }, border: { display: false }, ticks: { color: '#10b981', stepSize: 25, callback: (v) => v + '%' } } },
      plugins: { legend: { display: true, align: 'end', labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 8, padding: 14 } }, tooltip: { callbacks: { label: (c) => (c.dataset.yAxisID === 'y2' ? ` Warm: ${c.raw}% (${q[c.dataIndex].w} leads)` : ` Leads: ${c.raw}`) } } } } });

    splitRows('#offline', grp(rows, 'offline').map((g) => ({ ...g, color: g.label === 'Yes' ? '#10b981' : '#f59e0b' })), s.n);
    const local = grp(rows, (r) => (r.city === 'Nashik' ? 'Nashik city' : 'Outside Nashik')).map((g) => ({ ...g, color: g.label === 'Nashik city' ? '#6366f1' : '#22d3ee' }));
    splitRows('#local', local, s.n);

    const top = cities.slice(0, 10);
    const rest = cities.slice(10).reduce((a, c) => a + c.n, 0);
    if (rest) top.push({ label: `Other (${cities.length - 10})`, n: rest });
    chart('ch-city', { type: 'bar', data: { labels: top.map((x) => x.label), datasets: [{ data: top.map((x) => x.n), backgroundColor: hGrad('rgba(99,102,241,.95)', 'rgba(34,211,238,.85)'), borderRadius: 8, borderSkipped: false, maxBarThickness: 20 }] },
      options: { indexAxis: 'y', scales: { x: gridScale({ beginAtZero: true, ticks: { precision: 0, color: css('--fg-3') } }), y: noGrid({ ticks: { color: css('--fg-2') } }) }, plugins: { tooltip: { callbacks: { label: (c) => ` ${c.raw} leads (${pct(c.raw, s.n)}%)` } } } } });
  }

  function renderTracker(rows) {
    const q = state.tSearch.trim().toLowerCase();
    const list = rows.filter((r) => (!state.tStatus || r.status === state.tStatus) && (!q || [r.city, r.qualification, r.sub_status, r.bde, r.last_outcome, r.platform, r.offline].join(' ').toLowerCase().includes(q)));
    const { k, dir } = state.sort;
    list.sort((a, b) => { const x = a[k], y = b[k]; const c = typeof x === 'number' ? x - y : String(x).localeCompare(String(y)); return c * dir || (b.no - a.no); });
    $('#t-count').textContent = `Showing ${list.length} of ${rows.length} leads`;
    $$('#tb-leads th').forEach((th) => { th.classList.toggle('asc', th.dataset.k === k && dir === 1); th.classList.toggle('desc', th.dataset.k === k && dir === -1); });
    $('#tb-leads tbody').innerHTML = list.map((r) => `<tr><td class="num muted">${r.no}</td><td>${dShort(r.date)}</td><td class="muted">${esc(r.time)}</td><td>${esc(r.city)}</td><td>${esc(r.qualification)}</td><td>${esc(r.offline)}</td><td>${esc(r.platform)}</td><td>${who(r.bde)}</td><td><span class="pill ${statusClass(r.status)}">${esc(r.status)}</span></td><td>${esc(r.sub_status)}</td><td class="num">${r.calls}</td><td class="muted">${esc(r.last_outcome)}</td></tr>`).join('') || '<tr><td colspan="12" class="muted">No leads match.</td></tr>';
  }

  // ---------- orchestration ----------
  const RENDER = { overview: renderOverview, campaign: renderCampaign, sales: renderSales, audience: renderAudience, tracker: renderTracker };
  function render() {
    const rows = filtered();
    const s = summarize(rows);
    renderLede(s);
    RENDER[state.tab](rows, s);
  }
  function openTab(id, push = true) {
    if (!RENDER[id]) id = 'overview';
    state.tab = id;
    $$('.page').forEach((p) => { p.hidden = p.id !== id; });
    $$('.nav-item').forEach((b) => { const on = b.dataset.tab === id; b.classList.toggle('active', on); b.setAttribute('aria-selected', on); });
    $('#page-title').textContent = TITLES[id];
    if (push && location.hash !== '#' + id) history.replaceState(null, '', '#' + id);
    render();
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
  }

  function fillSelect(sel, values, fmt = (v) => v) {
    values.forEach((v) => sel.add(new Option(fmt(v), v)));
  }

  function init() {
    const saved = localStorage.getItem('scope-theme');
    if (saved) document.documentElement.dataset.theme = saved;
    chartDefaults();
    $('#updated').textContent = window.LEADS_UPDATED || '—';

    fillSelect($('#f-date'), [...new Set(ALL.map((r) => r.date))].sort(), dLong);
    fillSelect($('#f-platform'), [...new Set(ALL.map((r) => r.platform))].sort());
    fillSelect($('#f-bde'), [...new Set(ALL.map((r) => r.bde))].sort((a, b) => (a === 'Unassigned') - (b === 'Unassigned') || a.localeCompare(b)));
    fillSelect($('#t-status'), STATUS.filter((st) => ALL.some((r) => r.status === st)));

    [['#f-date', 'date'], ['#f-platform', 'platform'], ['#f-bde', 'bde']].forEach(([sel, key]) => $(sel).addEventListener('change', (e) => { state[key] = e.target.value; render(); }));
    $('#t-status').addEventListener('change', (e) => { state.tStatus = e.target.value; render(); });
    $('#t-search').addEventListener('input', (e) => { state.tSearch = e.target.value; render(); });
    $('#reset').addEventListener('click', () => { state.date = state.platform = state.bde = ''; ['#f-date', '#f-platform', '#f-bde'].forEach((s) => { $(s).value = ''; }); render(); });
    $('#theme').addEventListener('click', () => { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = t; localStorage.setItem('scope-theme', t); chartDefaults(); render(); });
    $$('#tb-leads th').forEach((th) => th.addEventListener('click', () => { const k = th.dataset.k; state.sort = { k, dir: state.sort.k === k ? -state.sort.dir : (k === 'no' || k === 'calls' || k === 'date' ? -1 : 1) }; render(); }));
    $$('.nav-item').forEach((b) => b.addEventListener('click', () => openTab(b.dataset.tab)));
    window.addEventListener('hashchange', () => openTab(location.hash.slice(1), false));

    // print every tab
    let before = null;
    window.addEventListener('beforeprint', () => { before = state.tab; $$('.page').forEach((p) => { p.hidden = false; }); const rows = filtered(), s = summarize(rows); Object.values(RENDER).forEach((fn) => fn(rows, s)); });
    window.addEventListener('afterprint', () => { if (before) openTab(before, false); before = null; });

    if (!ALL.length) { $('#lede').textContent = 'No data found: run scripts/clean_leads.py to create data/leads.js.'; return; }
    if (!window.Chart) $('#lede').insertAdjacentHTML('afterend', '<p class="lede" style="color:var(--rose)">Charts could not load (no internet connection to cdn.jsdelivr.net). Numbers and tables still work.</p>');
    openTab(location.hash.slice(1) || 'overview', false);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
