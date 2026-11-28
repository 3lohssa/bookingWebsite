# Invitation booking website

## GitHub Pages deployment

For the live GitHub Pages website, follow [GOOGLE-SHEETS-SETUP.md](GOOGLE-SHEETS-SETUP.md). It uses the root `index.html`, `app.js`, and `config.js` with an Apps Script endpoint, and a private Sheet as the inbox. The Node server below is an optional local alternative. Google Sheets collection has been implemented and mock-tested, but requires your actual Apps Script deployment URL and a live browser submission test before it is connected.

An English invitation flow with multiple dates, per-day food and activity choices, and private contact information. Submissions are saved as **pending** in SQLite. No email is sent and no Google Calendar connection is required.

## Run locally

Requires Node.js 24 or newer. No package installation is needed.

1. Copy `.env.example` to `.env`.
2. Generate an admin password using `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` and place the result in `ADMIN_TOKEN` in `.env`. Keep it private.
3. Run `npm start` from this folder.
4. Open `http://localhost:3000` for the invitation and `http://localhost:3000/admin` for your private inbox. Unlock with your admin password.

Use the localhost address exactly as shown: the submission origin must match `PUBLIC_ORIGIN`. Opening `index.html` directly remains a demo and will not save bookings to the server.

The inbox displays dates, plans for each day, the contact method and contact info, notes, and receipt time. Download JSON makes a local backup. The admin password stays in page memory and is cleared on refresh or Lock. Reset demo clears only that browser’s receipt; it does not delete server submissions.

## Hosting

This version requires a running Node server and a **persistent disk**. It cannot collect submissions through GitHub Pages or static hosting alone. Set `HOST=0.0.0.0`, `PUBLIC_ORIGIN` to the exact HTTPS website origin, and `DATA_DIR` to a private persistent directory. Keep `.env` and `data/` out of Git and out of any public file server. Use one server process. Back up the SQLite database using SQLite’s backup tools, including when WAL mode is in use. A reverse proxy must forward to this Node server; the built-in rate limit uses the direct peer address, so a shared proxy can share the submission limit.

The website does not read calendar availability; selected days are requests, subject to your confirmation. No calendar events, guest invitations, email notifications, or automatic confirmations are created. Invitations remain pending in this version; contact the visitor through their selected method to confirm.

## Checks

Run `npm test`. Tests cover authenticated access, private database paths, invalid plans and dates, submission replay, idempotency-key conflicts, and persistence after a server restart. No external accounts are used by tests.
