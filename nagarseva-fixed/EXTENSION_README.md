# NagarSeva 2.0 extension

This extension preserves the existing Express app, JSON complaint store, admin
dashboard, uploads, and existing complaint records.

## Run

```sh
npm install
npm start
```

Open `http://localhost:4004`. To use another port, set `PORT` before starting:

```sh
PORT=5000 npm start
```

Run the rule-based analyzer tests with:

```sh
npm test
```

## Demonstrate the modules

1. Choose a complaint type and location, then enter a description in English or
   Tamil. Select **Analyze Complaint** to see the category, possible cause,
   recommended action, and suggested priority. The cause is a suggestion and
   must be confirmed by an on-site inspection.
2. Submit a complaint. Its description and rule-based analysis are saved with
   the new record and shown in the admin complaint list. Existing JSON records
   remain compatible; the extension does not require a data migration.
3. Use the language selector to choose English or Tamil for the new module text
   and browser speech locale. Text is not automatically translated.
4. In **Complaint Status & Help Assistant**, type a question for help or paste a
   real complaint UUID from the confirmation/history. The status response comes
   from that record. The microphone button uses browser speech recognition when
   available; the text input remains available in unsupported browsers.
5. In the admin dashboard, sign in and open **All Complaints** to see each new
   description and its analysis. Update status as before, then confirm the
   status assistant reports the changed status.

Browser speech recognition requires a supported browser and microphone
permission; browsers commonly require a secure context (HTTPS or localhost).
Without those, use the text input.

## Admin login and first-run setup

Admin routes (complaint list, status update, delete) now require a login token issued by
`POST /api/admin/login`; the dashboard handles this automatically. Logins are rate-limited.

- Set `ADMIN_PASSWORD` before `npm start` to choose / change the password of the `admin` account.
- On a brand-new install with no admin and no `ADMIN_PASSWORD`, a random password is generated and
  printed once in the console (the old fixed default is gone).
- An `admins.json` created by the old version keeps working; if you never changed it, the password is
  still `admin123`, so set `ADMIN_PASSWORD` now.

Still to do before real public use: citizens identify themselves by mobile number only (no OTP), and the
admin session store is in memory (restart = log in again).

See `CHANGES.md` for everything that was fixed in the review.
