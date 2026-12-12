# Dakhil's Wallet

A private, serverless app for tracking personal spending. Import credit card and bank statements (CSV or Excel), sort transactions into categories automatically, flag unusual charges, track reimbursements and explore the results on a dashboard.

**Your statements never leave your device.** There is no backend. The app is a set of static files, and everything you import is stored in your own browser or in a file you choose.

Version: **1.4.0** (shown next to the app name in the header)

## Where your data is stored

You pick the location in **Settings → Where your data is stored**.

| Option | Where | Browsers |
|---|---|---|
| Browser storage (default) | IndexedDB in this browser profile on this device | All modern browsers, including iPhone and Android |
| Database file | A `.json` file you choose, for example in Documents or a synced folder. Changes are written straight into the file | Chrome and Edge on desktop (File System Access API) |
| Database file on a phone | Open a `.json` database file from Files, iCloud Drive, Google Drive or Downloads. It is loaded into the local database on the phone, and **Save** overwrites that database (no new files). **Export a copy** sends a file to the share sheet (Save to Files, Drive…) or downloads it, only when you ask | Phones, Safari, Firefox (any browser without the File System Access API) |
| Backup / restore | A `.json` file you download and later restore | All browsers |

Notes:
- Browser storage can be cleared by the browser when space runs low. Use **Ask the browser to keep data** in Settings, and download a backup from time to time.
- **Save** always overwrites the one database: the local database, or the database file on desktop Chrome and Edge. It never creates a new file.
- **Refresh** (the circular arrow in the header) checks for a new version of the app and reloads your saved data. If you have unsaved changes, it asks whether to save them first. This is useful when the app is installed on a phone's home screen, where there is no browser reload button.
- With a database file, the browser asks for permission again after a restart. Click **Reconnect** in the banner when it appears.
- When autosave is on, changes are saved about a second after you make them.
- Data from older versions, which was kept in `localStorage`, is moved to the new storage the first time the app opens.

## Dashboard

- The main chart shows spending per month with payments and the monthly average. Hover over or tap a month to see its total and the change from the month before. The 3M, 6M, 1Y, YTD and ALL buttons change the period.
- **Monthly coverage** is a grid of cards (or card holders) by month, showing purchases per month. A month with no transactions after a card was first used is marked **missing**, usually a statement that hasn't been imported yet. A month far below that card's usual total is outlined as possibly incomplete. Tap a cell to see that month's transactions, or tap a missing cell to go to Import.
- The **Transactions** page shows purchase and payment totals per card and per card holder for the current filters. Tap a tile to filter by it. Filters include sub category, tag and type (including split costs).
- Purchases marked as reimbursable, whether still awaiting payment or already reimbursed, are left out of every chart, total and monthly average. They appear on the Review page.
- **Split costs**: mark a purchase as *Split: others paid part of it* (for example a group dinner you paid and friends paid you back in cash). Enter the percentage others paid back, or tap the number of people to split it evenly. Only your share counts as spending.
- **Cash flow**: enter your monthly take-home pay and what you pay outside your cards (rent or mortgage, loan payments, bills, other cash spending). The chart stacks card spending and those amounts each month against your take-home pay and shows what's left.
- **Spending by category** shows each month as 100% of that month's spending; hover for the dollar amounts. The last bar is the average household in your region, for comparison.
- **You vs. average household** compares your spending mix with the regional average from the U.S. Bureau of Labor Statistics Consumer Expenditure Survey (2022, Table 1800, by region). The BLS categories are grouped into this app's categories plus housing, loans and other cash spending; personal insurance and pension payroll deductions are left out. Choose the U.S. average, Northeast, Midwest, South or West under Cash flow. The cash amounts are added to these comparisons only when no card, holder or category filter is set.
- **Credit line use** shows, for each card with a credit limit (set in Settings → Cards), that month's purchases as a percentage of the limit, with a 30% guideline. Hover to see the split between card holders.
- **Tags**: add tags such as *moving*, *college fees* or *home improvement* to any transaction, or tag a whole filtered list with **Tag all shown** on the Transactions page. *Spending by tag* totals them; tap a bar or any tag chip to list those transactions.
- **Largest purchases** has an edit button on each row. A back-to-top button appears once you scroll down.
- **Light and dark themes**: use the button in the header, or choose Light, Dark or "Same as this device" in Settings.

## Settings

- **Card holders**: the people who use the cards.
- **Cards**: each card has a name, a statement format, a usual holder and an optional credit limit. Renaming a card also renames it on every transaction.
- **Statement formats**: built-in templates for common US banks. You can edit any of them, reset them, or add your own. To add one, upload a sample export, the app guesses the header row and column mapping, and you check the result in the preview. Formats support:
  - a single amount column, with purchases as either positive or negative numbers, or separate debit and credit columns;
  - optional category, merchant and card holder columns;
  - US (MM/DD) or day-first (DD/MM) dates;
  - European number formats such as `1.234,56`;
  - title or summary lines above the header row.

### Built-in formats

These were put together from public descriptions of each bank's export, not from real exports. Check them against a real export from your bank, and adjust them in Settings if your bank has changed its layout.

| Format | Expected header |
|---|---|
| Chase credit card | Transaction Date, Post Date, Description, Category, Type, Amount, Memo |
| Chase checking | Details, Posting Date, Description, Amount, Type, Balance, Check or Slip # |
| Bank of America credit card | Posted Date, Reference Number, Payee, Address, Amount |
| Bank of America checking | Date, Description, Amount, Running Bal. (summary lines above are skipped) |
| American Express | Date, Description, Card Member, Account #, Amount, … |
| Discover | Trans. Date, Post Date, Description, Amount, Category |
| Apple Card | Transaction Date, Clearing Date, Description, Merchant, Category, Type, Amount (USD), Purchased By |
| Capital One | Transaction Date, Posted Date, Card No., Description, Category, Debit, Credit |
| Citi | Status, Date, Description, Debit, Credit, Member Name |
| U.S. Bank | Date, Transaction, Name, Memo, Amount |
| Wells Fargo | No header: date, amount, `*`, check number, description |

When you import a file, the app detects its format from the header. Wells Fargo exports have no header, so pick that format by hand.

## Running locally

The app runs from any static file server. A server is needed because service workers and file storage do not work from `file://`.

```powershell
python -m http.server 8080
```

Then open http://localhost:8080.

## Deploying (still serverless)

Upload the folder as-is to any static host. No build step is needed.

- **GitHub Pages**: Settings → Pages → deploy from a branch, root folder.
- **Netlify / Cloudflare Pages**: drag and drop the folder, or connect the repo with no build command.
- **Azure Static Web Apps**: app location `/`, no API, no build output folder.

The host only serves the code. Statements are processed in the browser and are never uploaded.

## Privacy and security

- All libraries are bundled locally in `vendor/`: Chart.js 4.4.1 and SheetJS 0.20.3. The app loads nothing from a CDN.
- A strict Content Security Policy (`connect-src 'self'`) stops the page from sending data to any other site.
- No analytics, cookies or tracking.
- The app is an installable PWA (`manifest.webmanifest`). Its service worker (`sw.js`) caches the app so it works offline.

## Recommendations for future releases

1. **Encrypted backups**: protect backup files with a passphrase using WebCrypto (AES-GCM with a PBKDF2 or Argon2 key).
2. **Optional sync with no server of your own**: save the database file in a folder that iCloud, OneDrive or Dropbox already syncs, or add end-to-end encrypted sync later.
3. **Tests**: add unit tests for `parseAmount`, `parseDate`, `detectFormat` and categorization, using real (anonymized) sample exports.
4. **Release checklist**: bump `APP_VERSION` in `js/app.js` and `CACHE` in `sw.js` together, so installed copies pick up the new files.
5. **Security headers on the host**: also send the CSP, `X-Content-Type-Options: nosniff` and `Referrer-Policy: no-referrer` as HTTP headers. Most static hosts support this through a `_headers` file or `staticwebapp.config.json`.

## Project layout

```
index.html            app shell and all pages
styles.css            styles (desktop and mobile)
js/rules.js           categories, colors and matching rules
js/formats.js         statement formats, detection and conversion
js/storage.js         IndexedDB, file storage and backups
js/app.js             import, dashboard, review, transactions
js/settings.js        Settings page and format editor
vendor/               Chart.js and SheetJS (local copies)
sw.js, manifest.webmanifest, img/   PWA files and icons
```
