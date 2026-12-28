# Ugro Digital (`ugro.us`) — Global Agency Platform & 6-Tool AI Utility Grid

Complete zero-dollar stack powered by **GitHub + Cloudflare Pages + Cloudflare Workers AI + Google Apps Script**.

## What Is Included
- `public/index.html` — Global agency website, refined vector logo + favicon, verified 5.0-star Google social proof, **all 6 interactive free SMB tools**, **Pre-Qualification Checklist** routed to `ugro.teams7@gmail.com` (zero public contact details shown), and post-submit **WhatsApp handoff** to `+14376004300`.
- `public/favicon.svg` & `public/logo.svg` — Refined brand emblem & favicon inspired by the original UGRO Digital mark.
- `public/llms.txt`, `public/robots.txt`, `public/sitemap.xml` — SEO & AI-Search (GEO) files.
- `worker/src/index.js` & `worker/wrangler.toml` — Cloudflare Edge Worker handling real-time audits, Workers AI briefs, and lead routing.
- `google-apps-script/Code.gs` — Google Sheets CRM, Branded PDF Scorecard generator, and safe email dispatcher (auto-switches to Brevo before hitting Gmail's 100/day cap).
- `.github/workflows/daily-cycle.yml` & `scripts/` — Automated 24-hour GitHub Actions cron engine.

---

## 15-Minute Deployment Guide

### Step 1: Deploy the Website Live on Cloudflare Pages (5 mins)
1. Unzip this folder and push all files to a new GitHub repository named `ugro-us`.
2. In **Cloudflare Dashboard → Workers & Pages → Create → Pages → Import an existing Git repository**, select `ugro-us`.
3. Configure build settings:
   - **Framework preset:** `None`
   - **Build command:** *(leave blank)*
   - **Build output directory:** `public`
4. Click **Save and Deploy**, then open **Custom domains** and add `ugro.us` and `www.ugro.us`.
5. **Activate Instant Lead Delivery:** Submit one test entry on the Pre-Qualification form on `https://ugro.us`. FormSubmit will send a one-time confirmation email to `ugro.teams7@gmail.com`—click **Activate Form** once, and all future leads arrive directly in that inbox!

### Step 2: Activate Google Sheets CRM & PDF Scorecard Engine (5 mins)
1. Create a blank Google Sheet named `Ugro Digital CRM`.
2. Open **Extensions → Apps Script**, paste `google-apps-script/Code.gs`, and save.
3. Under **Project Settings → Script Properties**, add:
   - `SHARED_SECRET` = any strong random string (e.g. `ugro_secret_2026_x9`)
   - `LEAD_INBOX` = `ugro.teams7@gmail.com`
   - `BREVO_API_KEY` = *(optional free Brevo key for >70 emails/day)*
4. Click **Deploy → New deployment → Web app** (`Execute as: Me`, `Who has access: Anyone`) and copy the Web App URL.

### Step 3: Deploy the Cloudflare AI Worker (3 mins)
1. In your terminal inside `/worker`, run:
   ```bash
   npx wrangler login
   npx wrangler secret put GAS_WEBHOOK_URL
   npx wrangler secret put GAS_SHARED_SECRET
   npx wrangler deploy
   ```
2. Copy your deployed `https://ugro-ai-worker.<subdomain>.workers.dev` URL, paste it into `UGRO_CONFIG.WORKER_API_URL` near the top of `public/index.html`, and push to GitHub.

### Step 4: Enable the 24-Hour GitHub Actions Cycle (2 mins)
1. In your GitHub repo, open **Settings → Secrets and variables → Actions**.
2. Add two Repository Secrets: `GAS_WEBHOOK_URL` and `GAS_SHARED_SECRET`.
3. Open the **Actions** tab and click **Run workflow** once to test immediately.
