# Scope · Keyword Rankings Dashboard

A static dashboard of where **scope.org.in** ranks on Google, by keyword and location. It shows monthly search volume, competition, keyword difficulty, CPC and rank, filtered by **Nashik, Pune, Mumbai, Maharashtra or India**, plus course, intent, competition and report month.

It reads two files and needs no server, sheet or login.

## What it shows

KPIs (keywords tracked, volume, average rank, top 10, estimated clicks, not ranking), rank distribution, volume by course, month-over-month trend, location comparison, quick wins (ranks 4 to 20), movers, a course by location heatmap, and a sortable keyword table with CSV export. Light and dark theme.

## Tabs

The page has three tabs in the header. Each has its own link: `#keywords`, `#search`, `#traffic`.

- **Keyword Rankings** (`#keywords`): the built-in keyword dashboard below, from `data/keywords.csv`.
- **Search Visibility** (`#search`) and **Traffic Report** (`#traffic`): the two pages of the Data Studio (Looker Studio) report *SCOPE (scope.org.in) - SEO & Traffic Dashboard*, embedded live. They read Google Search Console and Google Analytics 4 and refresh in Data Studio, so nothing here needs updating.

Notes on the embedded report:
- Embedding is turned on in the report (File, Embed report).
- Who can see it here follows the report's **Share** settings in Data Studio, not this repo. If it is shared only with specific Google accounts, visitors must be signed in with one of them.
- Each report tab loads only when it is first opened (`assets/tabs.js`). To point a tab at another report page, change the `data-src` and the "Open full screen" link in `index.html`.

## Data

- `data/keywords.csv`: one row per **keyword × location × month**. Columns: `month` (YYYY-MM), `keyword`, `cluster`, `intent`, `page`, `geo` (India, Maharashtra, Mumbai, Pune or Nashik), `volume`, `competition` (Low / Medium / High), `kd` (0 to 100), `cpc` (INR), `rank` (position; `0` or empty means not in the top 50).
- `data/keywords-meta.json`: `{"sample": true}` shows a "Sample data" banner. **Set it to `false` (or delete the file) once the CSV holds real data.**

**Add a new month:** append that month's rows to `data/keywords.csv` and push. Older months stay in the month picker, and Movers and the trend compare each month with the one before.

The shipped CSV is **placeholder data**, not measured figures. Get real numbers from Google Search Console (Performance, Queries, filtered by country and region) plus volume and difficulty from Semrush, Ahrefs or Google Keyword Planner. The repo is public, so `data/` is public too.

## Deploy on Netlify

1. **Add new project, Import an existing project, GitHub, this repo.**
2. Leave the build command empty; `netlify.toml` publishes the repo root (`.`).
3. Every push to the production branch redeploys.

## Project layout

```
index.html              page (three tabs)
assets/tabs.js          tab switching and lazy loading of the embedded report
assets/style.css        design
assets/app.js           dashboard logic (Chart.js 4 from jsDelivr)
data/keywords.csv       keyword data
data/keywords-meta.json banner flag
netlify.toml            Netlify settings
```

## Run locally

```bash
python3 -m http.server 8888   # then open http://localhost:8888
```

## Earlier lead dashboard

The Overview, Campaign, Sales Team, Candidate Profile and Lead Tracker tabs were removed from the page and script. They are still in git history (commit `424a008`). The `netlify/` functions and `scripts/dev-server.mjs` that served them are left in place but unused.
