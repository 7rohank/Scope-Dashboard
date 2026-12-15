/* Scope · Lead Intelligence
 * Loads lead rows live from the Google Sheet through Netlify functions and draws every tab:
 *   /          public view: /api/leads (no names, phone numbers or call notes)
 *   /admin     admin view:  /api/admin-leads (password) adds the Lead Tracker and contact details
 * The page checks the sheet again every minute and redraws only when something changed.
 */
(() => {
  'use strict';
  let ALL = [];
  const ADMIN = /^\/admin\/?$/.test(location.pathname) || new URLSearchParams(location.search).has('admin');
  const KEY_STORE = 'scope-admin-key';
  const POLL_MS = 60000;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const state = { date: '', platform: '', bde: '', tab: 'overview', kwGeo: 'India', kwMonth: '', kwCluster: '', kwIntent: '', kwComp: '', kwQ: '', kwSort: { k: 'volume', dir: -1 }, tStatus: '', tSearch: '', sort: { k: 'no', dir: -1 } };
  const STATUS = ['Warm', 'Cold', 'Junk', 'Not updated'];
  const SC = { Warm: '#34d399', Cold: '#60a5fa', Junk: '#fb7185', 'Not updated': '#94a3b8' };
  const BDE_C = ['#818cf8', '#22d3ee', '#fbbf24', '#f472b6', '#a78bfa'];
  const OUTCOME_C = { 'Meeting / visit planned': '#34d399', 'Spoke to lead': '#22d3ee', 'No answer': '#94a3b8', 'Call declined': '#fbbf24', 'Line busy': '#a78bfa', 'Missed meeting': '#fb923c', 'Not interested': '#fb7185', 'Test lead': '#64748b', 'Not called yet': '#475569' };
  const STAGES = [
    ['Not updated', '#94a3b8'], ['Attempted', '#a78bfa'], ['Call Back', '#fbbf24'], ['Interested', '#22d3ee'],
    ['Meeting Scheduled', '#818cf8'], ['Meeting Done', '#34d399'], ['Not Interested', '#fb7185'],
  ];
  const TITLES = { overview: 'Overview', campaign: 'Campaign performance', sales: 'Sales team', profile: 'Candidate profile', keywords: 'Keyword rankings', tracker: 'Lead tracker' };
  let SNAP = '';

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
    up: '<path d="M12 19V5M5 12l7-7 7 7"/>',
    down: '<path d="M12 5v14M19 12l-7 7-7-7"/>',
    play: '<path d="M7 4l13 8-13 8z"/>',
  };
  const svg = (k) => `<svg viewBox="0 0 24 24">${ICON[k] || ''}</svg>`;

  // ---------- helpers ----------
  const pct = (a, n) => (n ? Math.round((1000 * a) / n) / 10 : 0);
  const fmtN = (v) => Number(v).toLocaleString('en-IN');
  const dShort = (s) => new Date(s + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const dLong = (s) => new Date(s + 'T00:00:00Z').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  const dWk = (s) => new Date(s + 'T00:00:00Z').toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' });
  const hr = (h) => `${h % 12 || 12} ${h % 24 < 12 ? 'AM' : 'PM'}`;
  const hrShort = (h) => `${h % 12 || 12}${h % 24 < 12 ? 'a' : 'p'}`;
  const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const initials = (n) => n.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  let BDE_NAMES = [];
  const bdeColor = (name) => { const i = BDE_NAMES.indexOf(name); return i < 0 ? '#64748b' : BDE_C[i % BDE_C.length]; };
  const groupBy = (rows, key) => { const m = new Map(); rows.forEach((r) => { const k = typeof key === 'function' ? key(r) : r[key]; if (!m.has(k)) m.set(k, []); m.get(k).push(r); }); return m; };
  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  const statusClass = (s) => (s === 'Not updated' ? 'nu' : s);
  const lastRemark = (r) => (r.remarks && r.remarks.length ? r.remarks[r.remarks.length - 1] : '');
  const ago = (t) => { const s = Math.round((Date.now() - t) / 1000); return s < 10 ? 'just now' : s < 60 ? `${s}s ago` : s < 3600 ? `${Math.round(s / 60)} min ago` : new Date(t).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }); };
  const isDark = () => document.documentElement.dataset.theme === 'dark';

  const filtered = (opts = {}) => ALL.filter((r) => (opts.ignoreDate || !state.date || r.date === state.date) && (!state.platform || r.platform === state.platform) && (!state.bde || r.bde === state.bde));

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
  const allDays = () => [...new Set(ALL.map((r) => r.date))].sort();
  const daily = (rows) => {
    const days = allDays().filter((d) => !state.date || d === state.date);
    const m = groupBy(rows, 'date');
    return days.map((d) => { const g = m.get(d) || []; return { date: d, n: g.length, warm: g.filter((r) => r.status === 'Warm').length, meetings: g.filter((r) => r.meeting).length, byStatus: STATUS.map((s) => g.filter((r) => r.status === s).length) }; });
  };

  /* Period comparison: latest half of the selected days vs the half before.
   * Returns null when fewer than 2 days are selected. */
  function comparePeriods(rows) {
    const days = [...new Set(rows.map((r) => r.date))].sort();
    if (days.length < 2) return null;
    const h = Math.floor(days.length / 2);
    const recent = new Set(days.slice(days.length - h)), prior = new Set(days.slice(days.length - 2 * h, days.length - h));
    return { a: summarize(rows.filter((r) => prior.has(r.date))), b: summarize(rows.filter((r) => recent.has(r.date))), h };
  }
  function delta(cmp, key, { rate = false, goodUp = true } = {}) {
    if (!cmp) return '';
    const a = cmp.a[key], b = cmp.b[key];
    let txt, dir;
    if (rate) { const d = Math.round((b - a) * 10) / 10; dir = Math.sign(d); txt = `${Math.abs(d)} pts`; }
    else { if (!a) return ''; const d = Math.round(((b - a) / a) * 100); dir = Math.sign(d); txt = `${Math.abs(d)}%`; }
    const cls = dir === 0 ? 'flat' : (dir > 0) === goodUp ? 'good' : 'bad';
    const tip = `Last ${cmp.h} day${cmp.h > 1 ? 's' : ''} vs the ${cmp.h} before: ${rate ? a + '% → ' + b + '%' : a + ' → ' + b}`;
    return `<span class="delta ${cls}" title="${esc(tip)}">${dir ? svg(dir > 0 ? 'up' : 'down') : ''}${dir ? txt : 'No change'}</span>`;
  }

  // ---------- motion ----------
  function countUp(el, to, suffix = '') {
    const dec = !Number.isInteger(to);
    if (reduceMotion || !isFinite(to)) { el.textContent = (dec ? to.toFixed(1) : fmtN(to)) + suffix; return; }
    const t0 = performance.now(), dur = 900;
    const step = (t) => { const p = Math.min(1, (t - t0) / dur); const e = 1 - Math.pow(1 - p, 4); const v = to * e; el.textContent = (dec ? v.toFixed(1) : fmtN(Math.round(v))) + suffix; if (p < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  const later = (fn) => requestAnimationFrame(() => requestAnimationFrame(fn));

  // ---------- tooltip & toast ----------
  const tipEl = $('#tip');
  const showTip = (e, html) => { tipEl.innerHTML = html; tipEl.style.opacity = 1; const w = tipEl.offsetWidth, h = tipEl.offsetHeight; let x = e.clientX + 14, y = e.clientY + 14; if (x + w > innerWidth - 8) x = e.clientX - w - 14; if (y + h > innerHeight - 8) y = e.clientY - h - 14; tipEl.style.left = x + 'px'; tipEl.style.top = y + 'px'; };
  const hideTip = () => { tipEl.style.opacity = 0; };
  let toastT;
  const toast = (msg) => { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2200); };

  // ---------- KPI cards ----------
  function sparkSvg(values, color) {
    if (!values || values.length < 2) return '';
    const max = Math.max(...values, 1), w = 100, h = 32;
    const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - (v / max) * (h - 4) - 2]);
    const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    const id = 'sg' + Math.random().toString(36).slice(2, 8);
    return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".35"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs><path d="${line} L${w} ${h} L0 ${h}Z" fill="url(#${id})" stroke="none"/><path d="${line}" stroke="${color}" stroke-width="2" fill="none" vector-effect="non-scaling-stroke"/></svg>`;
  }
  function kpis(target, items) {
    const el = $(target);
    el.className = `kpis cols-${items.length}`;
    el.innerHTML = items.map((k) => `
      <div class="kpi" style="--accent:${k.accent}">
        <div class="kpi-top"><span class="kpi-label">${esc(k.label)}</span><span class="kpi-icon">${svg(k.icon)}</span></div>
        <div class="kpi-value${k.text != null ? ' text' : ''}" data-v="${k.value ?? ''}" data-suffix="${k.suffix || ''}">${k.text != null ? esc(k.text) : '0'}</div>
        <div class="kpi-sub">${k.delta || ''}${k.chip != null ? `<span class="chip">${esc(k.chip)}</span>` : ''}<span>${esc(k.sub || '')}</span></div>
        ${k.spark ? `<div class="spark">${sparkSvg(k.spark, k.accent)}</div>` : ''}
      </div>`).join('');
    $$('.kpi-value:not(.text)', el).forEach((v) => countUp(v, +v.dataset.v, v.dataset.suffix));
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
    d.font.family = 'Inter, system-ui, sans-serif';
    d.font.size = 12;
    d.color = css('--fg-2');
    d.borderColor = css('--grid');
    d.maintainAspectRatio = false;
    d.animation.duration = reduceMotion ? 0 : 900;
    d.animation.easing = 'easeOutQuart';
    d.plugins.legend.display = false;
    Object.assign(d.plugins.tooltip, {
      backgroundColor: css('--surface-solid'), titleColor: css('--fg'), bodyColor: css('--fg-2'),
      borderColor: css('--line-2'), borderWidth: 1, padding: 12, cornerRadius: 12,
      titleFont: { weight: '700', family: 'Sora, Inter, sans-serif' }, boxPadding: 5, usePointStyle: true, caretSize: 0,
    });
  }
  const tick = () => ({ padding: 8, color: css('--fg-3') });
  const gridScale = (extra = {}) => ({ grid: { color: css('--grid'), drawTicks: false }, border: { display: false }, ticks: { ...tick(), precision: 0 }, ...extra });
  const noGrid = (extra = {}) => ({ grid: { display: false }, border: { display: false }, ticks: tick(), ...extra });
  const vGrad = (c1, c2) => (ctx) => { const a = ctx.chart.chartArea; if (!a) return c1; const g = ctx.chart.ctx.createLinearGradient(0, a.top, 0, a.bottom); g.addColorStop(0, c1); g.addColorStop(1, c2); return g; };
  const hGrad = (c1, c2) => (ctx) => { const a = ctx.chart.chartArea; if (!a) return c1; const g = ctx.chart.ctx.createLinearGradient(a.left, 0, a.right, 0); g.addColorStop(0, c1); g.addColorStop(1, c2); return g; };
  const legendTop = { display: true, align: 'end', labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 7, boxHeight: 7, padding: 16, font: { weight: '600' } } };

  function legend(target, rows, total) {
    $(target).innerHTML = rows.map((r) => `<li><span class="sw" style="background:${r.color};box-shadow:0 0 8px ${r.color}"></span><span>${esc(r.label)}</span><span class="v">${fmtN(r.value)}</span><span class="p">${pct(r.value, total)}%</span></li>`).join('');
  }
  function ringSvg(value, color, size, stroke, cls = '') {
    const r = size / 2 - stroke / 2 - 1, C = 2 * Math.PI * r, off = C * (1 - Math.min(100, Math.max(0, value)) / 100);
    return `<svg viewBox="0 0 ${size} ${size}" class="${cls}"><defs><linearGradient id="rg-${cls}-${color.slice(1)}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${color}"/><stop offset="1" stop-color="${color}" stop-opacity=".55"/></linearGradient></defs><circle class="bgc" cx="${size / 2}" cy="${size / 2}" r="${r}"/><circle class="fgc" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="url(#rg-${cls}-${color.slice(1)})" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${reduceMotion ? off.toFixed(1) : C.toFixed(1)}" data-off="${off.toFixed(1)}"/></svg>`;
  }
  const animateRings = (root) => later(() => $$('.fgc', root).forEach((c) => { c.style.strokeDashoffset = c.dataset.off; }));

  // ---------- hero ----------
  function renderLede(s) {
    const range = s.dates.length ? (s.dates.length === 1 ? dLong(s.dates[0]) : `${dShort(s.dates[0])} – ${dShort(s.dates[s.dates.length - 1])}`) : 'the selected period';
    const scope = [state.platform, state.bde].filter(Boolean).join(' · ');
    $('#lede').innerHTML = s.n
      ? `<b>${fmtN(s.n)} leads</b>${scope ? ` from ${esc(scope)}` : ''} between <b>${esc(range)}</b>. <span class="hl">${s.warmRate}% are warm</span>, <b>${fmtN(s.meetings)}</b> meetings are booked and <b>${fmtN(s.nu)}</b> leads still need a status.`
      : 'No leads match these filters.';
    $('#reset').hidden = !(state.date || state.platform || state.bde);
  }

  // ---------- pages ----------
  function renderOverview(rows, s) {
    const d = daily(rows);
    const cmp = comparePeriods(rows);

    // Spotlight
    countUp($('#spot-total'), s.n);
    $('#spot-delta').innerHTML = delta(cmp, 'n');
    $('#spot-sub').textContent = s.days ? `${s.perDay} leads a day on average over ${s.days} day${s.days === 1 ? '' : 's'}` : '';
    chart('ch-spot', { type: 'line', data: { labels: d.map((x) => dLong(x.date)), datasets: [{ data: d.map((x) => x.n), borderColor: '#818cf8', borderWidth: 2.5, fill: true, backgroundColor: vGrad('rgba(129,140,248,.35)', 'rgba(129,140,248,0)'), pointRadius: 0, pointHoverRadius: 5, pointBackgroundColor: '#818cf8', tension: 0 }] },
      options: { layout: { padding: { top: 6 } }, interaction: { mode: 'index', intersect: false }, scales: { x: { display: false }, y: { display: false, beginAtZero: true } }, plugins: { tooltip: { callbacks: { label: (c) => ` ${c.raw} leads` } } } } });
    $('#ring-warm').innerHTML = ringSvg(s.warmRate, '#34d399', 136, 10, 'rw') + `<div class="ring-val"><b>${s.warmRate}%</b><span>${fmtN(s.warm)} warm</span></div>`;
    $('#ring-warm-sub').innerHTML = `${delta(cmp, 'warmRate', { rate: true })}`;
    $('#ring-meet').innerHTML = ringSvg(s.meetRate, '#a78bfa', 136, 10, 'rm') + `<div class="ring-val"><b>${s.meetRate}%</b><span>${fmtN(s.meetings)} booked</span></div>`;
    $('#ring-meet-sub').innerHTML = `${delta(cmp, 'meetRate', { rate: true })}`;
    animateRings($('.spotlight'));

    kpis('#kpis', [
      { label: 'Warm leads', value: s.warm, icon: 'flame', accent: '#34d399', delta: delta(cmp, 'warm'), sub: 'ready to convert', spark: d.map((x) => x.warm) },
      { label: 'Meetings booked', value: s.meetings, icon: 'calendar', accent: '#a78bfa', delta: delta(cmp, 'meetings'), sub: 'online or office visit', spark: d.map((x) => x.meetings) },
      { label: 'Meetings done', value: s.done, icon: 'check', accent: '#22d3ee', chip: `${pct(s.done, s.meetings)}%`, sub: 'show-up rate' },
      { label: 'Reached on call', value: s.reached, icon: 'phone', accent: '#60a5fa', chip: `${s.reachRate}%`, sub: 'real conversation' },
      { label: 'Need follow-up', value: s.followUp, icon: 'bolt', accent: '#fbbf24', sub: 'call back / attempted' },
      { label: 'Junk leads', value: s.junk, icon: 'x', accent: '#fb7185', delta: delta(cmp, 'junkRate', { rate: true, goodUp: false }), sub: `${s.junkRate}% of leads` },
    ]);

    chart('ch-daily', {
      data: {
        labels: d.map((x) => dLong(x.date)),
        datasets: [
          { type: 'bar', label: 'Leads', data: d.map((x) => x.n), backgroundColor: vGrad('rgba(129,140,248,.95)', 'rgba(167,139,250,.25)'), hoverBackgroundColor: '#a5b4fc', borderRadius: 12, borderSkipped: false, maxBarThickness: 52, order: 2 },
          { type: 'line', label: 'Warm', data: d.map((x) => x.warm), borderColor: '#34d399', backgroundColor: '#34d399', pointRadius: 5, pointHoverRadius: 7, pointBorderWidth: 3, pointBorderColor: css('--surface-solid'), borderWidth: 3, tension: 0, order: 1 },
        ],
      },
      options: { interaction: { mode: 'index', intersect: false }, scales: { x: noGrid(), y: gridScale({ beginAtZero: true }) },
        plugins: { legend: legendTop, tooltip: { callbacks: { afterBody: (it) => { const x = d[it[0].dataIndex]; return x ? `Meetings booked: ${x.meetings}` : ''; } } } } },
    });

    const st = STATUS.map((k) => ({ label: k, value: rows.filter((r) => r.status === k).length, color: SC[k] })).filter((x) => x.value);
    $('#donut-total').textContent = fmtN(s.n);
    legend('#lg-status', st, s.n);
    chart('ch-status', { type: 'doughnut', data: { labels: st.map((x) => x.label), datasets: [{ data: st.map((x) => x.value), backgroundColor: st.map((x) => x.color), borderWidth: 0, spacing: 4, borderRadius: 8, hoverOffset: 8 }] }, options: { cutout: '76%', plugins: { tooltip: { callbacks: { label: (c) => ` ${c.label}: ${c.raw} (${pct(c.raw, s.n)}%)` } } } } });

    // Funnel with drop-offs
    const steps = [
      ['Leads received', s.n], ['Assigned to a BDE', s.n - s.unassigned], ['Called at least once', rows.filter((r) => r.calls > 0).length],
      ['Reached', s.reached], ['Warm', s.warm], ['Meeting booked', s.meetings], ['Meeting done', s.done],
    ];
    $('#funnel').innerHTML = steps.map(([label, v], i) => {
      const prev = i ? steps[i - 1][1] : 0;
      const drop = i && prev ? Math.round(((prev - v) / prev) * 100) : 0;
      return `${i ? `<div class="f-step"><span></span><span class="f-drop">${drop > 0 ? `<b>−${drop}%</b> drop-off` : ''}</span><span></span></div>` : ''}
        <div class="f-step"><span class="f-label" title="${esc(label)}">${esc(label)}</span><span class="f-track"><span class="f-bar ${i >= 4 ? 'good' : ''}" style="width:0%" data-w="${Math.max(pct(v, s.n), 6)}">${fmtN(v)}</span></span><span class="f-val">${pct(v, s.n)}%</span></div>`;
    }).join('');
    later(() => $$('#funnel .f-bar').forEach((b) => { b.style.width = b.dataset.w + '%'; }));

    // Highlights
    const ins = [];
    if (s.n) {
      ins.push(['insta', '#f472b6', `Instagram brings <b>${pct(s.ig, s.n)}%</b> of leads${s.ig < s.n ? `; Facebook brings the other ${fmtN(s.n - s.ig)}` : ''}.`]);
      const hours = [...groupBy(rows, 'hour')].map(([h, g]) => ({ h: +h, n: g.length })).sort((a, b) => b.n - a.n);
      if (hours[0]) ins.push(['clock', '#a78bfa', `Busiest hour is <b>${hr(hours[0].h)} – ${hr(hours[0].h + 1)}</b> sheet time (${hours[0].n} leads).`]);
      const q = [...groupBy(rows, 'qualification')].map(([k, g]) => ({ k, n: g.length, w: g.filter((r) => r.status === 'Warm').length })).filter((x) => x.n >= 5).sort((a, b) => b.w / b.n - a.w / a.n)[0];
      if (q) ins.push(['cap', '#34d399', `<b>${esc(q.k)}</b> leads convert best: <b>${pct(q.w, q.n)}%</b> warm (${q.w} of ${q.n}).`]);
      const b = [...groupBy(rows.filter((r) => r.bde !== 'Unassigned'), 'bde')].map(([k, g]) => ({ k, m: g.filter((r) => r.meeting).length })).sort((a, b2) => b2.m - a.m)[0];
      if (b && b.m) ins.push(['star', '#fbbf24', `<b>${esc(b.k)}</b> has booked the most meetings (${b.m}).`]);
      if (s.meetings) ins.push(['alert', '#fb7185', `Only <b>${fmtN(s.done)} of ${fmtN(s.meetings)}</b> booked meetings have happened. Confirm visits the day before to lift show-ups.`]);
      ins.push(['pin', '#22d3ee', `<b>${pct(s.nashik, s.n)}%</b> of leads are from Nashik city; the rest would travel for offline training.`]);
    }
    $('#insights').innerHTML = ins.map(([ic, col, html]) => `<li style="--accent:${col}"><span class="ic">${svg(ic)}</span><span>${html}</span></li>`).join('') || '<li><span>No leads match these filters.</span></li>';

    // Heatmap day x hour
    const days = d.map((x) => x.date);
    const cells = new Map();
    rows.forEach((r) => { const k = r.date + '|' + r.hour; cells.set(k, (cells.get(k) || 0) + 1); });
    const max = Math.max(1, ...cells.values());
    const accent = isDark() ? [129, 140, 248] : [99, 102, 241];
    let html = `<div class="hm-row"><span></span>${Array.from({ length: 24 }, (_, h) => `<span class="hm-hour">${h % 3 === 0 ? hrShort(h) : ''}</span>`).join('')}</div>`;
    html += days.map((dd) => `<div class="hm-row"><span class="hm-day">${dLong(dd)}</span>${Array.from({ length: 24 }, (_, h) => { const v = cells.get(dd + '|' + h) || 0; const a = v ? 0.22 + 0.78 * (v / max) : 0; const bg = v ? (v === max ? 'linear-gradient(135deg,#818cf8,#22d3ee)' : `rgba(${accent.join(',')},${a.toFixed(2)})`) : ''; return `<span class="hm-cell" data-d="${dd}" data-h="${h}" data-v="${v}" style="${bg ? `background:${bg}` : ''}">${v || ''}</span>`; }).join('')}</div>`).join('');
    const hm = $('#heatmap');
    hm.innerHTML = html;
    hm.onmousemove = (e) => { const c = e.target.closest('.hm-cell'); if (!c) return hideTip(); showTip(e, `<b>${dLong(c.dataset.d)}</b>\n${hr(+c.dataset.h)} – ${hr(+c.dataset.h + 1)}: ${c.dataset.v} lead${c.dataset.v === '1' ? '' : 's'}`); };
    hm.onmouseleave = hideTip;
  }

  function renderCampaign(rows, s) {
    const hours = Array.from({ length: 24 }, (_, h) => ({ h, n: rows.filter((r) => +r.hour === h).length, w: rows.filter((r) => +r.hour === h && r.status === 'Warm').length }));
    const peak = hours.reduce((a, b) => (b.n > a.n ? b : a), hours[0]);
    const cmp = comparePeriods(rows);
    kpis('#kpis-campaign', [
      { label: 'Leads per day', value: s.perDay, icon: 'trend', accent: '#818cf8', delta: delta(cmp, 'n'), sub: `${fmtN(s.n)} over ${s.days} days` },
      { label: 'Instagram share', value: pct(s.ig, s.n), suffix: '%', icon: 'insta', accent: '#f472b6', sub: `${fmtN(s.ig)} of ${fmtN(s.n)} leads` },
      { label: 'Warm rate', value: s.warmRate, suffix: '%', icon: 'flame', accent: '#34d399', delta: delta(cmp, 'warmRate', { rate: true }), sub: 'lead quality' },
      { label: 'Junk rate', value: s.junkRate, suffix: '%', icon: 'x', accent: '#fb7185', delta: delta(cmp, 'junkRate', { rate: true, goodUp: false }), sub: 'wrong / not interested' },
      { label: 'Peak hour (sheet time)', text: peak && peak.n ? `${hr(peak.h)}` : '—', icon: 'clock', accent: '#a78bfa', sub: peak && peak.n ? `${peak.n} leads in that hour` : '' },
    ]);

    const ads = [...groupBy(rows, (r) => [r.campaign, r.adset, r.ad, r.form].join('|'))].map(([k, g]) => { const [campaign, adset, ad, form] = k.split('|'); return { campaign, adset, ad, form, n: g.length, w: g.filter((r) => r.status === 'Warm').length, m: g.filter((r) => r.meeting).length, j: g.filter((r) => r.status === 'Junk').length, ig: g.filter((r) => r.platform === 'Instagram').length }; }).sort((a, b) => b.n - a.n);
    $('#creatives').innerHTML = ads.map((a) => `
      <article class="card creative">
        <div class="thumb"><span class="play">${svg('play')}</span><span class="tag">Video ad</span></div>
        <div class="cr-body">
          <div class="cr-path"><span>${esc(a.campaign)}</span>›<span>${esc(a.adset)}</span>›<span>${esc(a.form)}</span></div>
          <div class="cr-name">${esc(a.ad)}</div>
          <div class="muted small">${pct(a.ig, a.n)}% of this ad's leads came from Instagram</div>
          <div class="cr-stats"><div><b>${fmtN(a.n)}</b><span>Leads</span></div><div><b>${pct(a.w, a.n)}%</b><span>Warm (${a.w})</span></div><div><b>${pct(a.m, a.n)}%</b><span>Meeting (${a.m})</span></div><div><b>${pct(a.j, a.n)}%</b><span>Junk (${a.j})</span></div></div>
        </div>
      </article>`).join('') || '<article class="card muted">No leads match these filters.</article>';

    chart('ch-hour', { type: 'bar', data: { labels: hours.map((x) => hrShort(x.h)), datasets: [{ label: 'Leads', data: hours.map((x) => x.n), backgroundColor: hours.map((x) => (x.h === peak.h && x.n ? '#22d3ee' : 'rgba(129,140,248,.7)')), hoverBackgroundColor: '#a5b4fc', borderRadius: 6, borderSkipped: false }] },
      options: { scales: { x: noGrid({ ticks: { ...tick(), autoSkip: true, maxRotation: 0 } }), y: gridScale({ beginAtZero: true }) }, plugins: { tooltip: { callbacks: { title: (it) => `${hr(hours[it[0].dataIndex].h)} – ${hr(hours[it[0].dataIndex].h + 1)} (sheet time)`, label: (c) => ` ${c.raw} leads · ${hours[c.dataIndex].w} warm` } } } } });

    const pf = [...groupBy(rows, 'platform')].map(([k, g], i) => ({ label: k, value: g.length, color: k === 'Instagram' ? '#f472b6' : k === 'Facebook' ? '#60a5fa' : BDE_C[i] })).sort((a, b) => b.value - a.value);
    legend('#lg-platform', pf, s.n);
    chart('ch-platform', { type: 'doughnut', data: { labels: pf.map((x) => x.label), datasets: [{ data: pf.map((x) => x.value), backgroundColor: pf.map((x) => x.color), borderWidth: 0, spacing: 4, borderRadius: 8, hoverOffset: 8 }] }, options: { cutout: '74%', plugins: { tooltip: { callbacks: { label: (c) => ` ${c.label}: ${c.raw} (${pct(c.raw, s.n)}%)` } } } } });

    const d = daily(rows);
    chart('ch-quality-day', { type: 'bar', data: { labels: d.map((x) => dLong(x.date)), datasets: STATUS.map((st, i) => ({ label: st, data: d.map((x) => x.byStatus[i]), backgroundColor: SC[st], borderRadius: 5, borderSkipped: false, maxBarThickness: 52 })) },
      options: { interaction: { mode: 'index', intersect: false }, scales: { x: noGrid({ stacked: true }), y: gridScale({ stacked: true, beginAtZero: true }) }, plugins: { legend: legendTop } } });
  }

  function renderSales(rows, s) {
    const cmp = comparePeriods(rows);
    kpis('#kpis-sales', [
      { label: 'Calls logged', value: s.calls, icon: 'phone', accent: '#818cf8', chip: `${s.perLead}/lead`, sub: 'from call remarks' },
      { label: 'Reach rate', value: s.reachRate, suffix: '%', icon: 'target', accent: '#60a5fa', delta: delta(cmp, 'reachRate', { rate: true }), sub: `${fmtN(s.reached)} spoken to` },
      { label: 'Pending follow-up', value: s.followUp, icon: 'bolt', accent: '#fbbf24', sub: 'call back / attempted' },
      { label: 'No status yet', value: s.nu, icon: 'alert', accent: '#fb7185', chip: `${s.unassigned} unassigned`, sub: 'need an update' },
    ]);

    const bdes = [...groupBy(rows.filter((r) => r.bde !== 'Unassigned'), 'bde')].map(([k, g]) => ({ k, ...summarize(g) })).sort((a, b) => b.meetings - a.meetings || b.warm - a.warm);
    $('#leaderboard').innerHTML = bdes.map((b, i) => `
      <article class="card bde" style="--accent:${bdeColor(b.k)}">
        <div class="bde-top"><span class="avatar">${esc(initials(b.k))}${bdes.length > 1 && i < 2 ? `<span class="medal ${i ? 'silver' : ''}">${i + 1}</span>` : ''}</span><div><div class="bde-name">${esc(b.k)}</div><div class="bde-role">${i === 0 && bdes.length > 1 ? 'Top performer · most meetings' : 'Business Development Executive'}</div></div><div class="bde-lead"><b>${fmtN(b.n)}</b><span>leads · ${pct(b.n, s.n)}%</span></div></div>
        <div class="rings">
          <div class="ring"><div class="ring-wrap">${ringSvg(b.reachRate, '#60a5fa', 74, 7, 'r1')}<span class="ring-val">${b.reachRate}%</span></div>Reached</div>
          <div class="ring"><div class="ring-wrap">${ringSvg(b.warmRate, '#34d399', 74, 7, 'r2')}<span class="ring-val">${b.warmRate}%</span></div>Warm</div>
          <div class="ring"><div class="ring-wrap">${ringSvg(b.meetRate, '#a78bfa', 74, 7, 'r3')}<span class="ring-val">${b.meetRate}%</span></div>Meeting</div>
        </div>
        <div class="bde-stats"><div><b>${fmtN(b.calls)}</b><span>Calls</span></div><div><b>${b.perLead}</b><span>Per lead</span></div><div><b>${b.meetings}</b><span>Meetings</span></div><div><b>${b.nu}</b><span>No status</span></div></div>
      </article>`).join('') || '<article class="card muted">No BDE has leads in this filter.</article>';
    animateRings($('#leaderboard'));

    const sub = groupBy(rows, 'sub_status');
    const known = new Set(STAGES.map((x) => x[0]));
    const cols = [...STAGES, ...[...sub.keys()].filter((k) => !known.has(k)).map((k) => [k, '#64748b'])].filter(([k]) => sub.has(k));
    $('#board').innerHTML = cols.map(([k, col]) => { const g = sub.get(k); const w = g.filter((r) => r.status === 'Warm').length; return `<div class="col" style="--accent:${col}"><div class="col-head"><span><i></i>${esc(k)}</span></div><div class="col-num">${g.length}</div><div class="col-bar"><span style="width:0%" data-w="${pct(g.length, s.n)}"></span></div><div class="col-meta">${pct(g.length, s.n)}% of leads · ${w} warm</div></div>`; }).join('');
    later(() => $$('#board .col-bar span').forEach((b) => { b.style.width = b.dataset.w + '%'; }));

    chart('ch-bde', { type: 'bar', data: { labels: bdes.map((b) => b.k), datasets: [
      { label: 'Leads', data: bdes.map((b) => b.n), backgroundColor: 'rgba(129,140,248,.9)' },
      { label: 'Reached', data: bdes.map((b) => b.reached), backgroundColor: '#60a5fa' },
      { label: 'Warm', data: bdes.map((b) => b.warm), backgroundColor: '#34d399' },
      { label: 'Meetings', data: bdes.map((b) => b.meetings), backgroundColor: '#a78bfa' },
    ].map((x) => ({ ...x, borderRadius: 7, borderSkipped: false, maxBarThickness: 36 })) },
      options: { interaction: { mode: 'index', intersect: false }, scales: { x: noGrid({ ticks: { ...tick(), color: css('--fg-2'), font: { weight: '700' } } }), y: gridScale({ beginAtZero: true }) }, plugins: { legend: legendTop } } });

    const oc = [...groupBy(rows, 'last_outcome')].map(([k, g]) => ({ k, n: g.length })).sort((a, b) => b.n - a.n);
    chart('ch-outcome', { type: 'bar', data: { labels: oc.map((x) => x.k), datasets: [{ data: oc.map((x) => x.n), backgroundColor: oc.map((x) => OUTCOME_C[x.k] || '#64748b'), borderRadius: 8, borderSkipped: false, maxBarThickness: 22 }] },
      options: { indexAxis: 'y', scales: { x: gridScale({ beginAtZero: true }), y: noGrid({ ticks: { ...tick(), color: css('--fg-2') } }) }, plugins: { tooltip: { callbacks: { label: (c) => ` ${c.raw} leads (${pct(c.raw, s.n)}%)` } } } } });

    if (!ADMIN) return;
    const fu = rows.filter((r) => r.status !== 'Junk' && (['Call Back', 'Attempted', 'Not updated'].includes(r.sub_status) || r.status === 'Not updated')).sort((a, b) => (a.date + a.time < b.date + b.time ? -1 : 1));
    $('#fu-count').textContent = `${fu.length} waiting`;
    $('#tb-followup tbody').innerHTML = fu.map((r) => { const age = daysBetween(r.date, SNAP); const cls = age >= 4 ? 'old' : age >= 2 ? 'mid' : 'new'; return `<tr data-no="${r.no}"><td class="lead-id">#${r.no}</td><td><b>${esc(r.name || '—')}</b></td><td><span class="age ${cls}">${age ? age + 'd' : 'today'}</span></td><td>${esc(r.city)}</td><td>${esc(r.qualification)}</td><td>${who(r.bde)}</td><td><span class="pill ${statusClass(r.status)}">${esc(r.status)}</span></td><td>${esc(r.sub_status)}</td><td class="num">${r.calls}</td><td class="muted">${esc(r.last_outcome)}</td></tr>`; }).join('') || '<tr><td colspan="10" class="muted">Nothing waiting: every lead has a next step.</td></tr>';
  }
  const who = (b) => `<span class="who"><i style="background:${bdeColor(b)}">${esc(b === 'Unassigned' ? '?' : initials(b))}</i>${esc(b)}</span>`;

  function splitRows(target, groups, total) {
    $(target).innerHTML = groups.map((g) => `<div class="split-row"><span class="split-name"><i style="background:${g.color}"></i>${esc(g.label)}</span><span class="split-num">${fmtN(g.n)}<small>${pct(g.n, total)}%</small></span><span class="split-bar"><span style="width:0%;background:${g.color}" data-w="${pct(g.n, total)}"></span></span><span class="split-meta"><div><b>${pct(g.w, g.n)}%</b>Warm (${g.w})</div><div><b>${pct(g.m, g.n)}%</b>Meeting (${g.m})</div><div><b>${g.j}</b>Junk</div></span></div>`).join('') || '<p class="muted">No leads match these filters.</p>';
    later(() => $$(target + ' .split-bar span').forEach((b) => { b.style.width = b.dataset.w + '%'; }));
  }
  const grp = (rows, key) => [...groupBy(rows, key)].map(([label, g]) => ({ label, n: g.length, w: g.filter((r) => r.status === 'Warm').length, m: g.filter((r) => r.meeting).length, j: g.filter((r) => r.status === 'Junk').length })).sort((a, b) => b.n - a.n);

  function renderAudience(rows, s) {
    const q = grp(rows, 'qualification');
    const best = q.filter((x) => x.n >= 5).sort((a, b) => b.w / b.n - a.w / a.n)[0];
    const cities = grp(rows, 'city');
    kpis('#kpis-audience', [
      { label: 'Largest group', text: q[0] ? q[0].label : '—', icon: 'cap', accent: '#818cf8', sub: q[0] ? `${q[0].n} leads (${pct(q[0].n, s.n)}%)` : '' },
      { label: 'Best converting', text: best ? best.label : '—', icon: 'star', accent: '#34d399', sub: best ? `${pct(best.w, best.n)}% warm` : 'needs 5+ leads per group' },
      { label: 'Ready for offline', value: pct(s.offlineYes, s.n), suffix: '%', icon: 'check', accent: '#22d3ee', sub: `${fmtN(s.offlineYes)} said yes` },
      { label: 'From Nashik city', value: pct(s.nashik, s.n), suffix: '%', icon: 'pin', accent: '#fbbf24', sub: `${cities.length} cities in total` },
    ]);

    chart('ch-qual', { data: { labels: q.map((x) => x.label), datasets: [
      { type: 'bar', label: 'Leads', data: q.map((x) => x.n), backgroundColor: vGrad('rgba(129,140,248,.95)', 'rgba(34,211,238,.35)'), borderRadius: 12, borderSkipped: false, maxBarThickness: 56, yAxisID: 'y', order: 2 },
      { type: 'line', label: 'Warm %', data: q.map((x) => pct(x.w, x.n)), showLine: false, pointRadius: 8, pointHoverRadius: 10, pointBackgroundColor: '#34d399', pointBorderColor: css('--surface-solid'), pointBorderWidth: 3, yAxisID: 'y2', order: 1 },
    ] }, options: { interaction: { mode: 'index', intersect: false }, scales: { x: noGrid({ ticks: { ...tick(), color: css('--fg-2'), maxRotation: 0, autoSkip: false, callback: function (v) { const l = this.getLabelForValue(v); return l.length > 14 ? l.split(/ (?=[–/])| (?=\w+$)/) : l; } } }), y: gridScale({ beginAtZero: true }), y2: { position: 'right', min: 0, max: 100, grid: { display: false }, border: { display: false }, ticks: { color: '#34d399', stepSize: 25, callback: (v) => v + '%' } } },
      plugins: { legend: legendTop, tooltip: { callbacks: { label: (c) => (c.dataset.yAxisID === 'y2' ? ` Warm: ${c.raw}% (${q[c.dataIndex].w} leads)` : ` Leads: ${c.raw}`) } } } } });

    splitRows('#offline', grp(rows, 'offline').map((g) => ({ ...g, color: g.label === 'Yes' ? '#34d399' : '#fbbf24' })), s.n);
    splitRows('#local', grp(rows, (r) => (r.city === 'Nashik' ? 'Nashik city' : 'Outside Nashik')).map((g) => ({ ...g, color: g.label === 'Nashik city' ? '#818cf8' : '#22d3ee' })), s.n);

    const top = cities.slice(0, 10);
    const rest = cities.slice(10).reduce((a, c) => a + c.n, 0);
    if (rest) top.push({ label: `Other (${cities.length - 10} cities)`, n: rest });
    chart('ch-city', { type: 'bar', data: { labels: top.map((x) => x.label), datasets: [{ data: top.map((x) => x.n), backgroundColor: hGrad('rgba(129,140,248,.95)', 'rgba(34,211,238,.9)'), borderRadius: 8, borderSkipped: false, maxBarThickness: 20 }] },
      options: { indexAxis: 'y', scales: { x: gridScale({ beginAtZero: true }), y: noGrid({ ticks: { ...tick(), color: css('--fg-2') } }) }, plugins: { tooltip: { callbacks: { label: (c) => ` ${c.raw} leads (${pct(c.raw, s.n)}%)` } } } } });
  }

  function renderTracker(rows) {
    const q = state.tSearch.trim().toLowerCase();
    const list = rows.filter((r) => (!state.tStatus || r.status === state.tStatus) && (!q || [r.name, r.phone, r.city, r.qualification, r.sub_status, r.bde, r.last_outcome, r.platform, r.offline, '#' + r.no, ...(r.remarks || [])].join(' ').toLowerCase().includes(q)));
    const { k, dir } = state.sort;
    list.sort((a, b) => { const x = k === 'last_remark' ? lastRemark(a) : a[k] ?? '', y = k === 'last_remark' ? lastRemark(b) : b[k] ?? ''; const c = typeof x === 'number' ? x - y : String(x).localeCompare(String(y)); return c * dir || (b.no - a.no); });
    $('#t-count').textContent = `Showing ${list.length} of ${rows.length} leads`;
    $$('#tb-leads th').forEach((th) => { th.classList.toggle('asc', th.dataset.k === k && dir === 1); th.classList.toggle('desc', th.dataset.k === k && dir === -1); });
    $('#tb-leads tbody').innerHTML = list.map((r) => `<tr data-no="${r.no}"><td class="lead-id">#${r.no}</td><td><b>${esc(r.name || '—')}</b></td><td>${dShort(r.date)} <span class="muted">${esc(r.time)}</span></td><td>${esc(r.city)}</td><td>${esc(r.qualification)}</td><td>${esc(r.offline)}</td><td>${esc(r.platform)}</td><td>${who(r.bde)}</td><td><span class="pill ${statusClass(r.status)}">${esc(r.status)}</span></td><td>${esc(r.sub_status)}</td><td class="num">${r.calls}</td><td class="muted">${esc(r.last_outcome)}</td><td class="remark" title="${esc(lastRemark(r))}">${esc(lastRemark(r) || '—')}</td></tr>`).join('') || '<tr><td colspan="13" class="muted">No leads match.</td></tr>';
  }

  // ---------- lead drawer ----------
  function openLead(no) {
    const r = ALL.find((x) => x.no === +no);
    if (!r) return;
    $('#dr-title').textContent = r.name ? r.name : `Lead #${r.no}`;
    const tel = (r.phone || '').replace(/[^\d+]/g, '');
    const steps = [
      ['Lead received', `${dLong(r.date)}, ${r.time} (sheet time) via ${r.platform}`, true],
      ['Assigned to a BDE', r.bde === 'Unassigned' ? 'Not assigned yet' : r.bde, r.bde !== 'Unassigned'],
      ['Called', r.calls ? `${r.calls} call${r.calls > 1 ? 's' : ''} logged · latest: ${r.last_outcome}` : 'No calls logged yet', r.calls > 0],
      ['Reached', r.reached ? 'Had a real conversation' : 'Not reached yet', r.reached],
      ['Qualified', r.status === 'Not updated' ? 'No status yet' : `Marked ${r.status}`, r.status === 'Warm', r.status === 'Junk'],
      ['Meeting booked', r.meeting ? 'Online meeting or office visit booked' : 'Not booked', r.meeting],
      ['Meeting done', r.meeting_done ? 'Meeting happened' : 'Not yet', r.meeting_done],
    ];
    $('#dr-body').innerHTML = `
      <div><span class="pill ${statusClass(r.status)}">${esc(r.status)}</span> <span class="muted small">· ${esc(r.sub_status)} · Lead #${r.no}</span></div>
      ${tel ? `<div class="contact"><a class="btn" href="tel:${esc(tel)}">${svg('phone')}Call ${esc(r.phone)}</a><a class="ghost" href="https://wa.me/${esc(tel.replace(/^\+/, ''))}" target="_blank" rel="noopener">WhatsApp</a></div>` : ''}
      <dl class="dl">
        <div><dt>City</dt><dd>${esc(r.city)}</dd></div><div><dt>Qualification</dt><dd>${esc(r.qualification)}</dd></div>
        <div><dt>Offline in Nashik?</dt><dd>${esc(r.offline)}</dd></div><div><dt>BDE</dt><dd>${esc(r.bde)}</dd></div>
        <div><dt>Platform</dt><dd>${esc(r.platform)}</dd></div><div><dt>Calls</dt><dd>${r.calls}</dd></div>
        <div style="grid-column:1/-1"><dt>Ad</dt><dd>${esc(r.ad)} <span class="muted">· ${esc(r.adset)}</span></dd></div>
      </dl>
      <div><p class="section-title">Journey</p><ol class="timeline">${steps.map(([t, d, ok, miss]) => `<li class="${ok ? 'done' : miss ? 'miss' : ''}"><span class="dot"></span><b>${esc(t)}</b><span>${esc(d)}</span></li>`).join('')}</ol></div>
      ${r.remarks ? `<div><p class="section-title">Call notes</p>${r.remarks.length ? `<ol class="notes">${r.remarks.map((x, i) => `<li><span>Call ${i + 1}</span>${esc(x)}</li>`).join('')}</ol>` : '<p class="muted small">No call notes yet.</p>'}</div>` : ''}`;
    $('#scrim').hidden = false;
    later(() => { $('#drawer').classList.add('open'); $('#drawer').setAttribute('aria-hidden', 'false'); $('#dr-close').focus(); });
  }
  function closeLead() { $('#drawer').classList.remove('open'); $('#drawer').setAttribute('aria-hidden', 'true'); $('#scrim').hidden = true; }


  // ---------- keyword rankings ----------
  /* Data lives in data/keywords.csv (one row per keyword x location x month) and
   * data/keywords-meta.json. Add a new month by appending rows with that month; older
   * months stay in the file, so every report remains available in the month picker. */
  const KW_GEOS = ['India', 'Maharashtra', 'Mumbai', 'Pune', 'Nashik'];
  const CTR = [0, .28, .15, .11, .08, .06, .045, .035, .03, .025, .02];
  let KW = [], KW_MONTHS = [], KW_META = {}, KW_LOADED = false;
  const rankClass = (r) => (!r ? 'r5' : r <= 3 ? 'r1' : r <= 10 ? 'r2' : r <= 20 ? 'r3' : 'r4');
  const rankBadge = (r) => `<span class="rk ${rankClass(r)}">${r || '50+'}</span>`;
  const monthLabel = (m) => { const [y, mo] = m.split('-'); return new Date(Date.UTC(+y, +mo - 1, 1)).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' }); };
  const kwOpp = (d) => { const r = d.rank || 60; return Math.round(d.volume * (r <= 3 ? .1 : r <= 10 ? .6 : r <= 20 ? 1 : .7) * (1 - d.kd / 130)); };
  const kwClicks = (d) => (d.rank >= 1 && d.rank <= 10 ? d.volume * CTR[d.rank] : 0);

  function parseCsv(t) {
    const rows = []; let r = [], f = '', q = false;
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true;
      else if (c === ',') { r.push(f); f = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; r.push(f); f = ''; if (r.length > 1 || r[0] !== '') rows.push(r); r = []; }
      else f += c;
    }
    if (f !== '' || r.length) { r.push(f); rows.push(r); }
    return rows;
  }
  async function loadKeywords() {
    try {
      const [c, m] = await Promise.all([fetch('data/keywords.csv', { cache: 'no-cache' }), fetch('data/keywords-meta.json', { cache: 'no-cache' }).catch(() => null)]);
      if (!c.ok) throw new Error('csv ' + c.status);
      const p = parseCsv(await c.text());
      const hd = p[0].map((x) => x.trim().toLowerCase());
      KW = p.slice(1).map((r) => { const o = {}; hd.forEach((k, i) => { o[k] = (r[i] || '').trim(); }); return { month: o.month, keyword: o.keyword, cluster: o.cluster || 'Other', intent: o.intent || 'Other', page: o.page || '', geo: o.geo, volume: +o.volume || 0, competition: o.competition || 'Medium', kd: +o.kd || 0, cpc: +o.cpc || 0, rank: +o.rank || 0 }; })
        .filter((d) => d.keyword && d.month && KW_GEOS.includes(d.geo));
      KW_MONTHS = [...new Set(KW.map((d) => d.month))].sort();
      if (!KW_MONTHS.includes(state.kwMonth)) state.kwMonth = KW_MONTHS[KW_MONTHS.length - 1] || '';
      try { KW_META = m && m.ok ? await m.json() : {}; } catch { KW_META = {}; }
    } catch (e) { KW = []; KW_MONTHS = []; }
    KW_LOADED = true;
    fillKeywordFilters();
    if (state.tab === 'keywords') renderKeywords();
    else if (!ALL.length && location.hash === '#keywords' && signedIn()) openTab('keywords', false);
  }
  function fillKeywordFilters() {
    const mSel = $('#kw-month');
    mSel.innerHTML = KW_MONTHS.slice().reverse().map((m) => `<option value="${esc(m)}">${esc(monthLabel(m))}</option>`).join('');
    mSel.value = state.kwMonth;
    const refill = (sel, vals, key) => { while (sel.options.length > 1) sel.remove(1); vals.forEach((v) => sel.add(new Option(v, v))); sel.value = vals.includes(state[key]) ? state[key] : ''; state[key] = sel.value; };
    refill($('#kw-cluster'), [...new Set(KW.map((d) => d.cluster))].sort(), 'kwCluster');
    refill($('#kw-intent'), [...new Set(KW.map((d) => d.intent))].sort(), 'kwIntent');
  }
  const kwMatch = (d) => (!state.kwCluster || d.cluster === state.kwCluster) && (!state.kwIntent || d.intent === state.kwIntent) && (!state.kwComp || d.competition === state.kwComp) && (!state.kwQ || d.keyword.toLowerCase().includes(state.kwQ.toLowerCase()));
  function kwStats(list) {
    const ranked = list.filter((d) => d.rank > 0);
    return { n: list.length, vol: list.reduce((s, d) => s + d.volume, 0), ranked: ranked.length, top3: ranked.filter((d) => d.rank <= 3).length, top10: ranked.filter((d) => d.rank <= 10).length, avg: ranked.length ? ranked.reduce((s, d) => s + d.rank, 0) / ranked.length : 0, clicks: Math.round(list.reduce((s, d) => s + kwClicks(d), 0)) };
  }
  const kwSetLede = () => { $('#lede').innerHTML = KW_MONTHS.length ? `Where <b>scope.org.in</b> ranks on Google for course keywords in <b>${esc(state.kwGeo)}</b>, report month <b>${esc(monthLabel(state.kwMonth))}</b>. Compare Nashik, Pune, Mumbai, Maharashtra and India with the location filter.` : 'Keyword rankings from data/keywords.csv.'; };

  function renderKeywords() {
    kwSetLede();
    const nt = $('#kw-notice');
    if (!KW_LOADED) return;
    if (!KW.length) { nt.hidden = false; nt.innerHTML = '<b>No keyword data found.</b> Add <code>data/keywords.csv</code> (see the README) and redeploy.'; return; }
    nt.hidden = !KW_META.sample;
    if (KW_META.sample) nt.innerHTML = '<b>Sample data.</b> Volumes, competition and ranks are placeholders, not measured figures. Replace <code>data/keywords.csv</code> with your Search Console / Semrush / Ahrefs export.';
    const idx = KW_MONTHS.indexOf(state.kwMonth), prevMonth = idx > 0 ? KW_MONTHS[idx - 1] : '';
    const inMonth = (mo, geo) => KW.filter((d) => d.month === mo && d.geo === geo && kwMatch(d));
    const rows = inMonth(state.kwMonth, state.kwGeo);
    const prevRows = prevMonth ? inMonth(prevMonth, state.kwGeo) : [];
    const prevRank = new Map(prevRows.map((d) => [d.keyword, d.rank]));
    rows.forEach((d) => { const p = prevRank.get(d.keyword); d.chg = p && d.rank ? p - d.rank : null; d.score = kwOpp(d); });
    const s = kwStats(rows), ps = prevMonth ? kwStats(prevRows) : null;
    const dl = (cur, prev, goodUp = true, unit = '') => { if (!ps) return ''; const d = Math.round((cur - prev) * 10) / 10; if (!d) return '<span class="delta flat">No change</span>'; return `<span class="delta ${(d > 0) === goodUp ? 'good' : 'bad'}" title="vs ${esc(monthLabel(prevMonth))}">${svg(d > 0 ? 'up' : 'down')}${Math.abs(d)}${unit}</span>`; };
    kpis('#kpis-kw', [
      { label: 'Keywords tracked', value: s.n, icon: 'target', accent: '#818cf8', sub: `${s.ranked} ranking in the top 50` },
      { label: 'Monthly search volume', value: s.vol, icon: 'trend', accent: '#22d3ee', sub: state.kwGeo },
      { label: 'Average rank', value: Math.round(s.avg * 10) / 10, icon: 'star', accent: '#fbbf24', delta: dl(s.avg, ps ? ps.avg : 0, false), sub: 'of ranking keywords' },
      { label: 'Top 10 keywords', value: s.top10, icon: 'check', accent: '#34d399', delta: dl(s.top10, ps ? ps.top10 : 0), sub: `${s.top3} in the top 3` },
      { label: 'Est. monthly clicks', value: s.clicks, icon: 'bolt', accent: '#a78bfa', sub: 'from top-10 positions (estimate)' },
      { label: 'Not ranking', value: s.n - s.ranked, icon: 'alert', accent: '#fb7185', sub: 'outside the top 50' },
    ]);
    // rank distribution
    const bk = [0, 0, 0, 0, 0];
    rows.forEach((d) => { bk[!d.rank ? 4 : d.rank <= 3 ? 0 : d.rank <= 10 ? 1 : d.rank <= 20 ? 2 : 3]++; });
    chart('ch-kw-rank', { type: 'bar', data: { labels: ['1 to 3', '4 to 10', '11 to 20', '21 to 50', 'Not ranking'], datasets: [{ data: bk, backgroundColor: ['#34d399', '#86efac', '#fbbf24', '#fb7185', '#94a3b8'], borderRadius: 10, borderSkipped: false, maxBarThickness: 56 }] },
      options: { scales: { x: noGrid(), y: gridScale({ beginAtZero: true }) }, plugins: { tooltip: { callbacks: { label: (c) => ` ${c.raw} keywords (${pct(c.raw, s.n)}%)` } } } } });
    // volume by cluster
    const byC = [...groupBy(rows, 'cluster')].map(([k, g]) => ({ k, vol: g.reduce((a, d) => a + d.volume, 0), top10: g.filter((d) => d.rank > 0 && d.rank <= 10).length, n: g.length })).sort((x, y) => y.vol - x.vol);
    chart('ch-kw-cluster', { type: 'bar', data: { labels: byC.map((x) => x.k), datasets: [{ data: byC.map((x) => x.vol), backgroundColor: hGrad('rgba(129,140,248,.95)', 'rgba(34,211,238,.9)'), borderRadius: 8, borderSkipped: false, maxBarThickness: 20 }] },
      options: { indexAxis: 'y', scales: { x: gridScale({ beginAtZero: true }), y: noGrid({ ticks: { ...tick(), color: css('--fg-2'), autoSkip: false } }) }, plugins: { tooltip: { callbacks: { label: (c) => ` ${fmtN(c.raw)} searches/month`, afterLabel: (c) => ` ${byC[c.dataIndex].top10} of ${byC[c.dataIndex].n} keywords in the top 10` } } } } });
    // trend across months (selected location)
    const tr = KW_MONTHS.map((m) => ({ m, st: kwStats(inMonth(m, state.kwGeo)) }));
    chart('ch-kw-trend', { data: { labels: tr.map((x) => monthLabel(x.m)), datasets: [
      { type: 'bar', label: 'Top-10 keywords', data: tr.map((x) => x.st.top10), backgroundColor: 'rgba(52,211,153,.8)', borderRadius: 10, borderSkipped: false, maxBarThickness: 52, yAxisID: 'y', order: 2 },
      { type: 'line', label: 'Avg. rank', data: tr.map((x) => Math.round(x.st.avg * 10) / 10), borderColor: '#818cf8', backgroundColor: '#818cf8', tension: .3, pointRadius: 5, yAxisID: 'y2', order: 1 },
    ] }, options: { interaction: { mode: 'index', intersect: false }, scales: { x: noGrid(), y: gridScale({ beginAtZero: true }), y2: { position: 'right', reverse: true, grid: { display: false }, border: { display: false }, ticks: { color: '#818cf8' }, title: { display: true, text: 'Avg. rank (lower is better)', color: css('--fg-3') } } }, plugins: { legend: legendTop } } });
    // location comparison (all locations, other filters applied)
    const gs = KW_GEOS.map((g) => ({ g, st: kwStats(inMonth(state.kwMonth, g)) }));
    chart('ch-kw-geo', { data: { labels: gs.map((x) => x.g), datasets: [
      { type: 'bar', label: 'Top-10 share %', data: gs.map((x) => pct(x.st.top10, x.st.n)), backgroundColor: 'rgba(52,211,153,.8)', borderRadius: 10, borderSkipped: false, maxBarThickness: 48, yAxisID: 'y', order: 2 },
      { type: 'line', label: 'Avg. rank', data: gs.map((x) => Math.round(x.st.avg * 10) / 10), borderColor: '#fbbf24', backgroundColor: '#fbbf24', pointRadius: 6, showLine: false, yAxisID: 'y2', order: 1 },
    ] }, options: { interaction: { mode: 'index', intersect: false }, scales: { x: noGrid(), y: gridScale({ beginAtZero: true, max: 100, ticks: { ...tick(), callback: (v) => v + '%' } }), y2: { position: 'right', reverse: true, min: 0, grid: { display: false }, border: { display: false }, ticks: { color: '#fbbf24' } } }, plugins: { legend: legendTop } } });
    // quick wins
    const win = rows.filter((d) => d.rank >= 4 && d.rank <= 20).sort((x, y) => y.score - x.score).slice(0, 12);
    $('#tb-kwwin').innerHTML = '<thead><tr><th>Keyword</th><th class="num">Rank</th><th class="num">Volume</th><th class="num">Score</th></tr></thead><tbody>' + (win.map((d) => `<tr><td>${esc(d.keyword)}</td><td class="num">${rankBadge(d.rank)}</td><td class="num">${fmtN(d.volume)}</td><td class="num">${fmtN(d.score)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">No keywords between rank 4 and 20.</td></tr>') + '</tbody>';
    // movers
    const mv = rows.filter((d) => d.chg).sort((x, y) => Math.abs(y.chg) - Math.abs(x.chg)).slice(0, 12);
    $('#tb-kwmove').innerHTML = '<thead><tr><th>Keyword</th><th class="num">Was</th><th class="num">Now</th><th class="num">Change</th></tr></thead><tbody>' + (mv.map((d) => `<tr><td>${esc(d.keyword)}</td><td class="num">${prevRank.get(d.keyword)}</td><td class="num">${rankBadge(d.rank)}</td><td class="num ${d.chg > 0 ? 'mv-up' : 'mv-dn'}">${d.chg > 0 ? '▲' : '▼'} ${Math.abs(d.chg)}</td></tr>`).join('') || `<tr><td colspan="4" class="muted">${prevMonth ? 'No rank changes.' : 'Needs a second report month to compare.'}</td></tr>`) + '</tbody>';
    // heatmap
    const clusters = [...new Set(KW.filter(kwMatch).map((d) => d.cluster))].sort();
    $('#tb-kwheat').innerHTML = '<thead><tr><th>Course</th>' + KW_GEOS.map((g) => `<th>${esc(g)}</th>`).join('') + '</tr></thead><tbody>' + clusters.map((cl) => '<tr><td>' + esc(cl) + '</td>' + KW_GEOS.map((g) => {
      const L = KW.filter((d) => d.month === state.kwMonth && d.geo === g && d.cluster === cl && kwMatch(d) && d.rank > 0);
      if (!L.length) return '<td class="h h0">–</td>';
      const av = L.reduce((x, d) => x + d.rank, 0) / L.length;
      return `<td class="h ${av <= 10 ? 'h1' : av <= 20 ? 'h3' : 'h4'}">${Math.round(av)}</td>`;
    }).join('') + '</tr>').join('') + '</tbody>';
    // main table
    const { k, dir } = state.kwSort;
    const list = rows.slice().sort((x, y) => { let a = x[k], b = y[k]; if (k === 'rank') { a = a || 99; b = b || 99; } if (k === 'chg') { a = a ?? -99; b = b ?? -99; } const c = typeof a === 'number' ? a - b : String(a).localeCompare(String(b)); return c * dir || y.volume - x.volume; });
    $$('#tb-kw th').forEach((th) => { th.classList.toggle('asc', th.dataset.k === k && dir === 1); th.classList.toggle('desc', th.dataset.k === k && dir === -1); });
    $('#kw-count').textContent = `${list.length} keywords · ${state.kwGeo} · ${monthLabel(state.kwMonth)}`;
    $('#tb-kw tbody').innerHTML = list.map((d) => `<tr><td><b>${esc(d.keyword)}</b></td><td>${esc(d.cluster)}</td><td>${esc(d.intent)}</td><td class="muted">${esc(d.page)}</td><td class="num">${fmtN(d.volume)}</td><td><span class="cmp ${esc(d.competition)}">${esc(d.competition)}</span></td><td class="num">${d.kd}</td><td class="num">${d.cpc}</td><td class="num">${rankBadge(d.rank)}</td><td class="num ${d.chg > 0 ? 'mv-up' : d.chg < 0 ? 'mv-dn' : 'mv-0'}">${d.chg ? (d.chg > 0 ? '▲ ' : '▼ ') + Math.abs(d.chg) : '–'}</td><td class="num">${fmtN(d.score)}</td></tr>`).join('') || '<tr><td colspan="11" class="muted">No keywords match.</td></tr>';
    renderKeywords.rows = list;
  }
  function exportKeywordsCsv() {
    const list = renderKeywords.rows || [];
    const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    const head = ['month', 'location', 'keyword', 'course', 'intent', 'page', 'volume', 'competition', 'kd', 'cpc', 'rank', 'change'];
    const csv = [head.join(','), ...list.map((d) => [state.kwMonth, d.geo, d.keyword, d.cluster, d.intent, d.page, d.volume, d.competition, d.kd, d.cpc, d.rank || '', d.chg ?? ''].map(cell).join(','))].join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = `keywords-${state.kwGeo}-${state.kwMonth}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // ---------- orchestration ----------
  const RENDER = { overview: renderOverview, campaign: renderCampaign, sales: renderSales, profile: renderAudience, keywords: renderKeywords, ...(ADMIN ? { tracker: renderTracker } : {}) };
  function render() {
    if (state.tab === 'keywords') return renderKeywords();
    if (!ALL.length) return;
    const rows = filtered();
    const s = summarize(rows);
    renderLede(s);
    RENDER[state.tab](rows, s);
  }
  function moveGlider() {
    const a = $('.nav-item.active'), g = $('.nav-glider');
    if (a && g) g.style.transform = `translateY(${a.offsetTop}px)`;
  }
  function openTab(id, push = true) {
    if (!RENDER[id]) id = 'overview';
    state.tab = id;
    $$('.page').forEach((p) => { p.hidden = p.id !== id; });
    $$('.nav-item').forEach((b) => { const on = b.dataset.tab === id; b.classList.toggle('active', on); b.setAttribute('aria-selected', on); });
    moveGlider();
    $('.filters').style.display = id === 'keywords' ? 'none' : '';
    $('#eyebrow-text').textContent = id === 'keywords' ? 'SEO · Google rankings · scope.org.in' : 'Meta Lead Ads · Instagram & Facebook';
    $('#page-title').textContent = TITLES[id];
    $('#crumb').textContent = TITLES[id];
    document.title = `${TITLES[id]} · Scope`;
    if (push && location.hash !== '#' + id) history.replaceState(null, '', '#' + id);
    render();
    if (push) window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
  }

  function segmented(el, options, current, onPick) {
    el.innerHTML = options.map(([v, label, small]) => `<button type="button" role="radio" data-v="${esc(v)}" aria-checked="${v === current}">${esc(label)}${small ? `<small>${esc(small)}</small>` : ''}</button>`).join('');
    el.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; $$('button', el).forEach((x) => x.setAttribute('aria-checked', x === b)); onPick(b.dataset.v); };
  }
  function fillSelect(sel, values) { values.forEach((v) => sel.add(new Option(v, v))); }

  // ---------- live data ----------
  let lastSig = '', lastSync = 0, loading = false, dateSeg = () => {};
  const signedIn = () => !ADMIN || !!sessionStorage.getItem(KEY_STORE);
  function setSync(kind, label) {
    const el = $('#updated');
    el.classList.toggle('sync-err', kind === 'err');
    if (kind !== 'ok') el.textContent = label;
  }
  function tickSynced() { if (lastSync && !$('#updated').classList.contains('sync-err')) $('#updated').textContent = ago(lastSync); }

  function fillFilters() {
    const counts = groupBy(ALL, 'date');
    if (state.date && !counts.has(state.date)) state.date = '';
    dateSeg = () => segmented($('#f-date'), [['', 'All days', `${ALL.length} leads`], ...allDays().map((d) => [d, `${dWk(d)} ${dShort(d)}`, `${counts.get(d).length} leads`])], state.date, (v) => { state.date = v; render(); });
    dateSeg();
    const refill = (sel, vals, key) => { const cur = sel.value; while (sel.options.length > 1) sel.remove(1); vals.forEach((v) => sel.add(new Option(v, v))); sel.value = vals.includes(cur) ? cur : ''; state[key] = sel.value; };
    refill($('#f-platform'), [...new Set(ALL.map((r) => r.platform))].sort(), 'platform');
    refill($('#f-bde'), [...new Set(ALL.map((r) => r.bde))].sort((a, b) => (a === 'Unassigned') - (b === 'Unassigned') || a.localeCompare(b)), 'bde');
  }

  function setData(rows) {
    const before = ALL.length;
    ALL = rows;
    BDE_NAMES = [...new Set(ALL.map((r) => r.bde))].filter((b) => b !== 'Unassigned').sort();
    SNAP = ALL.reduce((m, r) => (r.date > m ? r.date : m), '');
    fillFilters();
    if (before) {
      const added = ALL.length - before;
      toast(added > 0 ? `Sheet updated: ${added} new lead${added > 1 ? 's' : ''}` : 'Sheet updated');
      render();
    } else {
      openTab(RENDER[location.hash.slice(1)] ? location.hash.slice(1) : 'overview', false);
    }
  }

  async function load({ manual = false } = {}) {
    if (loading) return;
    loading = true;
    $('#refresh').classList.add('spinning');
    if (!lastSync) setSync('wait', 'Connecting…');
    try {
      const headers = {};
      if (ADMIN) headers['x-admin-key'] = sessionStorage.getItem(KEY_STORE) || '';
      const res = await fetch(ADMIN ? '/api/admin-leads' : '/api/leads', { headers, cache: 'no-store' });
      const body = await res.json().catch(() => ({}));
      if (ADMIN && res.status === 401) { sessionStorage.removeItem(KEY_STORE); showLogin('Wrong password. Try again.'); return; }
      if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);
      lastSync = Date.now();
      setSync('ok');
      tickSynced();
      if (ADMIN) hideLogin();
      const rows = body.rows || [];
      const sig = JSON.stringify(rows);
      if (sig !== lastSig) { lastSig = sig; setData(rows); }
      else if (manual) toast('Already up to date');
    } catch (err) {
      setSync('err', 'Retrying…');
      if (!ALL.length) $('#lede').textContent = ADMIN ? `Could not load the sheet: ${err.message}` : 'The dashboard is temporarily unavailable. Please try again in a minute.';
      if (ADMIN && !$('#login').hidden) showLogin(err.message);
      if (manual) toast('Could not reach the sheet');
    } finally {
      loading = false;
      $('#refresh').classList.remove('spinning');
    }
  }

  // ---------- admin sign-in ----------
  function showLogin(msg = '') {
    $('#login').hidden = false;
    $('#login-err').textContent = msg;
    $('#login-btn').disabled = false;
    $('#login-btn').textContent = 'Sign in';
    setTimeout(() => $('#login-pass').focus(), 50);
  }
  function hideLogin() { $('#login').hidden = true; }

  function exportCsv() {
    const cols = ['no', 'name', 'phone', 'date', 'time', 'city', 'qualification', 'offline', 'platform', 'bde', 'status', 'sub_status', 'calls', 'last_outcome'];
    const cell = (v) => { const t = Array.isArray(v) ? v.join(' | ') : String(v ?? ''); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
    const csv = [[...cols, 'remarks'].join(','), ...filtered().map((r) => [...cols.map((c) => cell(r[c])), cell(r.remarks)].join(','))].join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `scope-leads-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function init() {
    const saved = localStorage.getItem('scope-theme');
    if (saved) document.documentElement.dataset.theme = saved;
    chartDefaults();
    if (!ADMIN) $$('.admin-only').forEach((el) => el.remove());
    document.body.classList.toggle('is-admin', ADMIN);

    $('#f-platform').addEventListener('change', (e) => { state.platform = e.target.value; render(); });
    $('#f-bde').addEventListener('change', (e) => { state.bde = e.target.value; render(); });
    $('#reset').addEventListener('click', () => { state.date = state.platform = state.bde = ''; $('#f-platform').value = ''; $('#f-bde').value = ''; dateSeg(); render(); });
    $('#theme').addEventListener('click', () => { const t = isDark() ? 'light' : 'dark'; document.documentElement.dataset.theme = t; localStorage.setItem('scope-theme', t); chartDefaults(); render(); });
    if (ADMIN) $('#share').addEventListener('click', async () => { const url = location.origin + '/' + (location.hash || ''); try { await navigator.clipboard.writeText(url); toast('Public link copied'); } catch { toast(url); } });
    if (ADMIN) $('#print').addEventListener('click', () => window.print());
    $('#refresh').addEventListener('click', () => { if (signedIn()) load({ manual: true }); });
    $('#dr-close').addEventListener('click', closeLead);
    $('#scrim').addEventListener('click', closeLead);
    $$('.nav-item').forEach((b) => b.addEventListener('click', () => openTab(b.dataset.tab)));
    window.addEventListener('hashchange', () => openTab(location.hash.slice(1), false));
    window.addEventListener('resize', moveGlider);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') return closeLead();
      if (e.target.closest('input, select, textarea') || e.metaKey || e.ctrlKey || e.altKey) return;
      if (ADMIN && !$('#login').hidden) return;
      const tabs = Object.keys(RENDER), i = +e.key - 1;
      if (i >= 0 && i < tabs.length) openTab(tabs[i]);
    });

    segmented($('#kw-geo'), KW_GEOS.map((g) => [g, g]), state.kwGeo, (v) => { state.kwGeo = v; renderKeywords(); });
    [['#kw-month', 'kwMonth'], ['#kw-cluster', 'kwCluster'], ['#kw-intent', 'kwIntent'], ['#kw-comp', 'kwComp']].forEach(([sel, key]) => $(sel).addEventListener('change', (e) => { state[key] = e.target.value; renderKeywords(); }));
    $('#kw-search').addEventListener('input', (e) => { state.kwQ = e.target.value; renderKeywords(); });
    $$('#tb-kw th').forEach((th) => th.addEventListener('click', () => { const k = th.dataset.k; state.kwSort = { k, dir: state.kwSort.k === k ? -state.kwSort.dir : (['keyword', 'cluster', 'intent', 'page', 'competition', 'rank'].includes(k) ? 1 : -1) }; renderKeywords(); }));
    $('#kw-dl').addEventListener('click', exportKeywordsCsv);
    loadKeywords();

    if (ADMIN) {
      segmented($('#t-status'), [['', 'All'], ...STATUS.map((st) => [st, st])], '', (v) => { state.tStatus = v; render(); });
      $('#t-search').addEventListener('input', (e) => { state.tSearch = e.target.value; render(); });
      $$('#tb-leads th').forEach((th) => th.addEventListener('click', () => { const k = th.dataset.k; state.sort = { k, dir: state.sort.k === k ? -state.sort.dir : (['no', 'calls', 'date'].includes(k) ? -1 : 1) }; render(); }));
      ['#tb-leads', '#tb-followup'].forEach((t) => $(t).addEventListener('click', (e) => { const tr = e.target.closest('tr[data-no]'); if (tr) openLead(tr.dataset.no); }));
      $('#dl').addEventListener('click', exportCsv);
      $('#logout').addEventListener('click', () => { sessionStorage.removeItem(KEY_STORE); location.href = '/'; });
      $('#login-form').addEventListener('submit', (e) => {
        e.preventDefault();
        sessionStorage.setItem(KEY_STORE, $('#login-pass').value);
        $('#login-pass').value = '';
        $('#login-btn').disabled = true;
        $('#login-btn').textContent = 'Checking…';
        $('#login-err').textContent = '';
        load();
      });
    }

    // Print every tab
    let before = null;
    window.addEventListener('beforeprint', () => { if (!ALL.length) return; before = state.tab; $$('.page').forEach((p) => { p.hidden = false; }); const rows = filtered(), s = summarize(rows); Object.values(RENDER).forEach((fn) => fn(rows, s)); });
    window.addEventListener('afterprint', () => { if (before) openTab(before, false); before = null; });

    $('#lede').textContent = 'Loading live data from the sheet…';
    if (!window.Chart) $('#lede').insertAdjacentHTML('afterend', '<p class="lede" style="color:var(--rose)">Charts could not load. Please check your connection and reload.</p>');
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(moveGlider);

    if (signedIn()) load(); else showLogin();
    setInterval(() => { if (document.visibilityState === 'visible' && signedIn()) load(); }, POLL_MS);
    setInterval(tickSynced, 10000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && signedIn() && Date.now() - lastSync > 30000) load(); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
