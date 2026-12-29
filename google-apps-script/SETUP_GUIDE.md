# Project Daddy — Google Sheets Sync & Family Setup Guide

Everything runs **100% free** using your own Google Sheet as the shared database & backup for all family phones.

---

## Part 1: Set Up Google Sheets Sync (5 minutes)

1. Go to [sheets.new](https://sheets.new) and create a blank Google Sheet. Name it **`Project Daddy Data`**.
2. In the top menu, click **Extensions → Apps Script**.
3. Delete any starter code in `Code.gs` and paste the entire contents of `google-apps-script/Code.gs`.
4. Near the top, change:
   ```js
   const SYNC_TOKEN = 'CHANGE_THIS_TO_YOUR_FAMILY_PASSCODE';
   ```
   to a private passcode you choose (e.g., `daddy-care-9421`).
5. Click **Save** (`Ctrl+S` / `Cmd+S`).
6. Click **Deploy → New deployment**.
   - Click the gear icon next to *Select type* → choose **Web app**.
   - **Description:** `Project Daddy Sync`
   - **Execute as:** `Me`
   - **Who has access:** `Anyone`
   - Click **Deploy**, authorize when Google prompts (*Advanced → Go to ... (unsafe) → Allow* since it's your own script).
7. Copy the **Web app URL** (it ends with `/exec`).

---

## Part 2: Connect Your Phone & Family Phones

1. Open **Project Daddy** → **Settings & Sync**.
2. Paste the **Web app URL** and your **Shared Family Passcode**.
3. Tap **Test Connection** → **Save Connection** → **Sync Now**.
   - The script automatically creates all 6 tabs inside your Google Sheet (`Vitals`, `Bills`, `Incidents`, `Medicines`, `Medicine_Orders`, `Settings`) and uploads the 15 starter medicines!
4. To connect **Mom, siblings, or caregiver**:
   - Tap **Share Family Setup Link** in Settings.
   - Send the link on WhatsApp. When they open it on their phone, sync configures itself automatically!
   - *(Each person can optionally type their own name under "This Phone's Profile" so their entries auto-fill `Logged by` and `Paid by`.)*

---

## Part 3: Install as an App (PWA) on Android & iPhone

To install to a phone's Home Screen, host the `dist/` build over HTTPS on any free host:
- **Netlify Drop:** Run `npm run build`, then drag the `dist/` folder onto [app.netlify.com/drop](https://app.netlify.com/drop).
- **Vercel / Cloudflare Pages / GitHub Pages:** Connect the folder/repo with build command `npm run build` and output directory `dist`.

Once opened in Chrome (Android) or Safari (iPhone):
- **Android (Chrome):** Menu `⋮` → **Add to Home screen / Install app**.
- **iPhone (Safari):** Share button → **Add to Home Screen**.

---

## Updating `Code.gs` Later
If you ever edit `Code.gs`: click **Deploy → Manage deployments → Edit (pencil) → New version → Deploy** so the existing `/exec` URL stays the same for everyone in the family.
