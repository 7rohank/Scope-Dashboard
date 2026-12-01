# Scope · Nashik Internship Lead Dashboard

A marketing and sales dashboard for the **Nashik Internship** Meta lead-ads campaign (Instagram & Facebook lead forms), built as a static site with no build step and no backend.

**Live:** https://scope-dashboard.netlify.app/ (hosted on Netlify, which redeploys on every push to `main`)

## What's inside

| Tab | What it shows |
| --- | --- |
| **Overview** | Total leads, warm leads, meetings booked/done, reach rate, junk rate, daily lead flow, lead quality, lead → meeting funnel, auto-generated highlights, result of the latest call |
| **Campaign** | Campaign → ad set → ad performance table, leads by hour of day (IST), platform split, lead quality by day |
| **Sales Team** | Calls logged, reach rate, follow-up backlog, a scorecard per BDE (reach / warm / meeting rings), BDE comparison, pipeline stage, follow-up queue |
| **Audience** | Qualification mix and which converts best, offline-training readiness, top cities, Nashik city vs outside |
| **Lead Tracker** | Every lead with filters, search, sortable columns and CSV download |

Global filters (date, platform, BDE) apply to every tab. Light/dark theme, responsive down to phone width, and print-friendly (every tab prints on its own page).

## Project layout

```
index.html              page shell
assets/style.css        design system & layout
assets/app.js           metrics + charts (Chart.js 4 from jsDelivr)
data/leads.js           cleaned lead rows the page reads (generated)
data/leads.csv          same rows as CSV (generated, used by "Download CSV")
scripts/clean_leads.py  turns the raw sheet export into the two data files
```

## Updating the data

1. In the Google Sheet, open **Sheet 2** → *File → Download → Comma-separated values (.csv)*.
2. Save it as `data/raw/sheet2.csv` (this folder is git-ignored. Never commit it).
3. Run:
   ```bash
   python scripts/clean_leads.py data/raw/sheet2.csv
   ```
4. Commit `data/leads.js` and `data/leads.csv` and push. Netlify republishes in about a minute.

## Privacy

The raw sheet contains names, phone numbers and free-text call notes. **None of that is published here.** The cleaning script:

- drops names, phone numbers, Meta lead ids and the sheet link;
- replaces each lead's free-text remarks with an outcome category (*No answer*, *Call declined*, *Meeting / visit planned*, *Not interested*, …);
- keeps only: date/time (IST), campaign/ad names, platform, qualification, offline answer, city, BDE, status, sub status and call counts.

## Metric definitions

- **Warm / Cold / Junk / Not updated**: the sheet's *Status* column (blank = Not updated).
- **Meetings booked**: Sub status is *Meeting Scheduled* or *Meeting Done*. **Meetings done**: *Meeting Done*.
- **Calls logged**: number of filled *Call Remark* columns.
- **Reached**: at least one remark records a real conversation (not "cnr", declined, busy, not connected, out of service).
- **Pending follow-up**: Sub status *Call Back* or *Attempted*.
- Times are converted from the Meta export to **IST**. City spellings are merged (Nasik/NASHIK → Nashik, Aurangabad → Chh. Sambhajinagar).

Cost metrics (CPL, cost per meeting, CTR) need ad-spend data, which the sheet doesn't have yet.

## Run locally

```bash
python -m http.server 8000
# open http://localhost:8000
```

## Hosting (Netlify)

The site is deployed by Netlify from this repo (`netlify.toml`: no build, publish the repo root).
Every push to `main` goes live in about a minute. The site is marked `noindex` so search engines skip it.
