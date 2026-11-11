# Review fixes (NagarSeva 2.0 – Module 3 & 4 + bilingual layer)

## Analyzer (`lib/analysis.js`) – Module 4
- Tamil words are inflected ("கசிகிறது", "பள்ளத்தில்", "குழாயில்", "வெள்ளத்தில்"). Terms ending in a
  virama ("குழாய்", "தண்ணீர்", "கசிவு"…) never matched them. Terms are now stems.
  Real stored complaint "சாலையில் தண்ணீர் கசிகிறது." was Low; now Medium.
- English matching is word-start only ("flight"/"slight" no longer = streetlight, "broad" ≠ road).
- Ties are broken by the citizen's selected type, not by object key order.
- "சேதம்" (generic damage) removed from road terms; "வெள்ள"/"பள்ள" spelled so they don't hit "வெள்ளை"/"பள்ளி".
- Text is NFC-normalised (typed vs speech-recognition Unicode).
- Result now has `basis` (description / selectedType / none).

## Status & Help assistant (`public/app.js`, `public/query-intent.js`) – Module 3
- An ID in the sentence now wins ("How is 22b887d1… going" used to return help text because of "how").
- "show" is no longer read as "how".
- Citizens no longer have to read out a 36-character UUID: 8-character reference codes work, and
  "what is the status of my complaint?" answers for the signed-in number's latest complaints.

## Server (`server.js`)
- Admin routes protected by login token; login rate-limited; no fixed default password on fresh installs.
- `/api/complaints` is admin-only; citizens use `/api/complaints/mine?mobile=` (own records, no PII of others).
- Voice notes were saved as `id.webm;codecs=opus` (served as octet-stream); extension is now clean.
- Long voice notes (>1 MB base64) failed the whole submission (multer fieldSize); limit raised to 25 MB.
- Only image files accepted as photo; extension forced from MIME type (uploaded `.html` was served from /uploads).
- Input validation (problem, mobile, coordinates, status values); 404 for unknown IDs.
- Corrupt `complaints.json` is never overwritten with `[]`; writes are atomic.
- Resolved complaints no longer count as duplicates; `nearbyCount` computed on read.
- JSON errors for upload/body problems; `X-Content-Type-Options: nosniff` on /uploads.

## Citizen page (`public/app.js`)
- Form is reset after a successful submit (it kept the audio + text, producing the 3-4 identical
  complaints seconds apart in `complaints.json`).
- History no longer downloads everyone's complaints.
- Stale address no longer submitted with new coordinates; mobile must be a valid Indian number.

## Admin page (`public/admin.js`)
- Complaints were merged by mobile+problem, so only the first could be updated/deleted. Each complaint
  now has its own card; repeat reports show as "N reports nearby" (location-based).
- Search / Clear buttons worked on nothing (`clearFilters` didn't exist); now filter list and map.
- `.high-alert` style didn't exist; added. "Confidence" relabelled "Evidence score" (it measures how much
  the citizen supplied, not AI confidence). Mismatch warning when selected type ≠ text category.
- Pending button, delete confirmation, logout, Enter key on login.

## Tests
`npm test` → 27 tests (analyzer, assistant intent, API integration on a temp data folder).
