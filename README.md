# HerdMaster by Anish

Mobile-first, offline-first Progressive Web App (PWA) for identifying and managing dairy cows on a farm. Built with vanilla HTML, CSS, ES Modules, IndexedDB, and a Service Worker — zero external runtime dependencies or build step required.

## Run Locally

Serve the folder over HTTP (required for ES Modules & Service Workers):

```bash
cd herdmaster
python3 -m http.server 4173
```

Then open `http://localhost:4173/` in Chrome, Safari, or Edge. To install on a phone for outdoor/parlour offline use, host the folder over HTTPS (e.g., GitHub Pages, Netlify, or Cloudflare Pages) and tap **Add to Home Screen** / **Install App**.

## Key Features

- **Quick-Add & Numeric Sorting**: 4-digit freeze-brand primary ID (auto-padded, sorted `0000` → `9999`), optional 5-digit ear tag, and **Save & Add Next** for rapid entry.
- **Photos, Breed & Age**: Camera/gallery multi-photo upload with client-side Canvas compression (`1024px` JPEG + `240px` thumbnail), breed dropdown, marking notes, and automatic age calculation.
- **2x2 Udder / Teat Tracker**: Tap `FL`, `FR`, `BL`, `BR` to cycle `Normal` → `Blind / 3-Teat` (corner `✕` badge) → `Active Issue / Mastitis` → `Normal`. Automatically badges the main herd card (`3-Teat (No BL)`, `Mastitis: FR`).
- **Parlour & Yard Notes**: One-tap toggle chips (`Slow Milker`, `Kicker`, `Always Last`, `Lame Prone`, `Mastitis History`, `3-Teat`), reusable custom tags, and free-text notes.
- **Bidirectional Family Tree**: Link Dam (Mother) and offspring (existing or new calves with sex, birth date, calving ease). Tapping linked cows jumps across active **and** archived records.
- **Health, Lameness & Withdrawal Timeline**: Track treatments, affected legs (`FL`, `FR`, `BL`, `BR`), active/resolved status, follow-up checks, drug withdrawal end dates, and notes. Colour-coded status dots (`Red` / `Amber` / `Green`).
- **Dashboard, Search, Filters & Views**: Quick Count Bar, Upcoming Reminders Banner, universal instant search, filter chips, dedicated **Calving Timeline** tab, **Alerts** tab, and **Archive / Sold / Culled** support.
- **Outdoor Themes & Backups**: Daylight, Parlour Dark, and High-Contrast themes; IndexedDB storage with explicit schema versioning (`src/db.js`); one-tap **Export Backup (JSON)**, **Import Backup (JSON)** (Merge or Replace), and **Export to CSV**.

## Future-Proof Schema Versioning

To add new optional cow fields in future releases:
1. Add the field default inside `normalizeCow()` in `src/models.js` and bump `APP_SCHEMA_VERSION`.
2. If you need new IndexedDB stores or indexes, increment `DB_VERSION` and add a matching handler under `MIGRATIONS` in `src/db.js`.
