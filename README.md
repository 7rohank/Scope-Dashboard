# Scope · Nashik Internship Lead Dashboard

A live marketing and sales dashboard for the **Nashik Internship** Meta lead-ads campaign (Instagram & Facebook lead forms). It reads the Google Sheet directly, so any lead added or updated in the sheet shows up on the dashboard within about a minute: no exports, scripts or commits.

| Link | Who it's for | What it shows |
| --- | --- | --- |
| `/` | anyone with the link | Overview, Campaign, Sales Team, Candidate Profile (no names, phone numbers or call notes) |
| `/admin` | admins (password) | everything above **plus** the Lead Tracker, the follow-up queue, names, phone numbers, every call note, and CSV export |

## How live updates work

```
Google Sheet (Sheet 2) ──► Netlify function ──► dashboard in the browser
                           /api/leads           checks again every 60 s and
                           /api/admin-leads     redraws only when data changed
```

- `netlify/functions/leads.mjs` reads the sheet's CSV export, cleans it and drops personal data. Netlify's CDN caches each answer for 30 seconds, so the sheet is read at most about twice a minute however many people are viewing.
- `netlify/functions/admin-leads.mjs` answers only when the request carries the admin password, and returns names, phone numbers and call remarks. It is never cached.
- The page polls every minute while it's open (and right away when you come back to the tab). The sidebar shows when it last synced, and **Refresh now** forces a check.

## Setup on Netlify

1. **Add new project → Import an existing project → GitHub → this repo.** Leave the build settings empty (`netlify.toml` covers them).
2. **Project configuration → Environment variables**, then add:

   | Key | Value |
   | --- | --- |
   | `SHEET_ID` | the id in the sheet URL: `docs.google.com/spreadsheets/d/<SHEET_ID>/edit` |
   | `SHEET_GID` | the tab id of Sheet 2: the number after `gid=` when Sheet 2 is open |
   | `ADMIN_PASSWORD` | a strong password for `/admin` |

3. **Deploys → Trigger deploy** so the functions pick up the variables.
4. The Google Sheet must stay shared as **Anyone with the link → Viewer** so the function can read it.

## Tabs

| Tab | What it shows |
| --- | --- |
| **Overview** | Total-leads trend, warm and meeting conversion rings, KPIs with period-over-period change, daily lead flow, lead quality, funnel with drop-offs, highlights, day × hour heatmap |
| **Campaign** | Ad cards (leads, warm %, meeting %, junk %), leads by hour, platform split, lead quality by day |
| **Sales Team** | BDE leaderboard with reach / warm / meeting rings, pipeline board, BDE comparison, latest call outcomes, and (admin only) the follow-up queue |
| **Candidate Profile** | Qualification mix and which converts best, offline-training readiness, top cities, Nashik city vs outside |
| **Keyword Rankings** | Monthly search volume, competition, KD, CPC and Google rank per keyword, filtered by Nashik / Pune / Mumbai / Maharashtra / India, course, intent and report month. KPIs, rank distribution, month-over-month trend, location comparison, quick wins, movers, course × location heatmap, sortable table and CSV export. Has its own filters (the date / platform / BDE filters don't apply) |
| **Lead Tracker** *(admin)* | Every lead with name, filters, search, sorting, CSV export; click a lead for phone/WhatsApp, call notes and its journey |

Global filters (date, platform, BDE) apply to every lead tab. Keyboard shortcuts 1–6. Light/dark theme, responsive down to phone width, and Export PDF prints every tab.

## Metric definitions

- **Warm / Cold / Junk / Not updated**: the sheet's *Status* column (blank = Not updated).
- **Meetings booked**: Sub status *Meeting Scheduled* or *Meeting Done*. **Meetings done**: *Meeting Done*.
- **Calls logged**: number of filled *Call Remark* columns.
- **Reached**: at least one remark records a real conversation (not "cnr", declined, busy, not connected, out of service).
- **Latest call**: the last remark reduced to a category (*No answer*, *Call declined*, *Meeting / visit planned*, *Not interested*, …).
- **Δ (change)**: the latest half of the selected days compared with the half before.
- Times are shown in **IST**. City spellings are merged (Nasik/NASHIK → Nashik, Aurangabad → Chh. Sambhajinagar).

Cost metrics (CPL, cost per meeting, CTR) need ad-spend data, which the sheet doesn't have yet.

## Project layout

```
index.html                         page (public and admin)
assets/style.css, assets/app.js    design and dashboard logic (Chart.js 4 from jsDelivr)
netlify/lib/leads.mjs              reads and cleans the sheet
netlify/functions/leads.mjs        public data  → /api/leads
netlify/functions/admin-leads.mjs  admin data   → /api/admin-leads
scripts/dev-server.mjs             local preview with the same routes
netlify.toml                       Netlify settings
```

## Run locally

Create a `.env` file (git-ignored) with `SHEET_ID`, `SHEET_GID` and `ADMIN_PASSWORD`, then:

```bash
node scripts/dev-server.mjs
# public:  http://localhost:8888
# admin:   http://localhost:8888/admin
```

## Privacy

This repo is public, so it holds **no lead data and no sheet id**. Personal details (names, phone numbers, call notes) leave the sheet only through the password-protected admin function. The public view still loads anonymised per-lead rows (date, city, qualification, status…) to draw its charts and filters.

## Keyword Rankings data

The tab reads two static files (no function or sheet needed):

- `data/keywords.csv`: one row per **keyword × location × month**. Columns: `month` (YYYY-MM), `keyword`, `cluster`, `intent`, `page`, `geo` (India, Maharashtra, Mumbai, Pune or Nashik), `volume`, `competition` (Low / Medium / High), `kd` (0–100), `cpc` (INR), `rank` (position; `0` or empty = not in the top 50).
- `data/keywords-meta.json`: `{"sample": true, ...}`. **Set `sample` to `false` (or delete the file) once the CSV holds real data**; this hides the "Sample data" banner.

**Add a new month:** append that month's rows to `data/keywords.csv` and push. Old months stay, so every report stays available in the month picker, and Movers / trend compare each month with the one before it.

The shipped CSV is **placeholder data**, not measured figures. Get real numbers from Google Search Console (Performance → Queries, filtered by country and region) plus volume and difficulty from Semrush, Ahrefs or Google Keyword Planner. Because the repo is public, `data/` is public too: don't put anything confidential in it.
