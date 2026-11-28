# GitHub Pages → private Google Sheet

The invitation stays on GitHub Pages. The Apps Script receives submissions and writes them into a private Google Sheet. No Google Calendar, email provider, or Cloud OAuth Client is needed. The script owner authorizes Sheets access once; visitors do not sign in.

## 1. Create the inbox under the correct account

1. Sign in to **welsey5950610@gmail.com** and open https://script.google.com/home/start.
2. Create a **New project**, named `Date invitation inbox`.
3. Replace the contents of `Code.gs` with this repository’s `apps-script/Code.gs`. Save.
4. In Project Settings, enable **Show appsscript.json manifest file in editor**. Replace that file with `apps-script/appsscript.json` from this repository. Save.
5. Select **setup** in the function selector, click **Run**, and authorize this script with the account above. If Google shows an unverified-app notice, proceed only after checking this is the project and code you just created.
6. Open the execution log. Copy the **Your private inbox** Google Sheet URL. Only you should have access to this Sheet; do not publish or publicly share it.

Setup can safely be rerun: it reuses the same spreadsheet. It creates no sample bookings.

## 2. Deploy the receiver

1. Click **Deploy → New deployment**.
2. Choose **Web app**.
3. Set **Execute as: Me** (`welsey5950610@gmail.com`).
4. Set **Who has access: Anyone** so visitors can submit without Google sign-in. This makes the submission endpoint public; it does not make the spreadsheet public. There is no public endpoint for listing invitations.
5. Click **Deploy** and complete any Google authorization.
6. Copy the **Web app URL ending in `/exec`**. Do not use the `/dev` URL.

## 3. Connect the existing website

Edit the root `config.js`:

```js
window.BOOKING_CONFIG = {
  appsScriptUrl: 'https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec'
};
```

Push `index.html`, `app.js`, and `config.js` together to the branch/folder used by GitHub Pages. If publishing the old `dist` folder, all three updated files are also in `date-invitation/dist` locally. The Apps Script source is copied manually into Google, not executed by GitHub Pages. No `.env`, passwords, database files, private Sheet data, or admin token belongs in this commit.

## 4. Verify after Pages finishes publishing

1. Open the `/exec` URL in a signed-out browser: it should show a small JSON response with `ok: true` and no booking data.
2. Open the GitHub Pages site, refresh, and use Reset demo if an old receipt is showing.
3. Submit a test name, two possible days, different food/activity choices for each day, and a test contact handle.
4. Confirm a **single row** appears in your private Sheet, including both days and both plans. Confirm the website shows the success screen only after Google acknowledges storage.
5. Use your Sheet as the inbox. The Status column starts as `pending`; change it manually when you contact someone to confirm.

The client uses a plain-text POST body and follows Google’s Content Service redirect, then checks the JSON receipt. It does **not** use `no-cors` or assume an unreadable response means success. If the browser reports a network/CORS error or returns a sign-in page, verify the deployment is available to **Anyone**, uses `/exec`, and runs as you. If a response is lost, retry unchanged: the request key prevents duplicate rows. We cannot verify this cross-origin flow until the actual Google deployment exists.

If you change Apps Script later, use **Deploy → Manage deployments → Edit → New version → Deploy** to update the existing deployment. Replacing code in the editor alone does not update the live `/exec` version.

## Operations

One row represents one invitation; proposed dates are alternatives, and nothing is automatically booked. All selected dates and their associated plans are kept in the Plans by day cell. Google sign-in protects viewing the private Sheet. Keep the Sheet private and use its normal export controls for backups. The endpoint validates data, neutralizes formula-like text, serializes writes, deduplicates retries, and has a basic global submission cap. This is a small-volume MVP, not a hardened public high-traffic form.

The previous Node/SQLite server remains an optional local alternative. Its `/admin` inbox does not display rows stored in Google Sheets. Reset demo only clears the browser receipt; it does not delete existing Sheet rows.

References: [Apps Script web apps](https://developers.google.com/apps-script/guides/web), [Content Service](https://developers.google.com/apps-script/guides/content).
