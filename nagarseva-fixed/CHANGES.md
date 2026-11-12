# Review fixes (NagarSeva 2.0 – Module 3 & 4 + bilingual layer)

## Module 1 — Voice-first chatbot (`public/chat-flow.js`, `public/voice.html`, `public/voice.js`, `public/voice.css`)
- A pure state machine drives the complaint flow: language -> name -> mobile ->
  problem -> description -> location -> photo(optional) -> summary/confirm ->
  submitted. No DOM, no fetch in the machine itself, so it is fully unit-testable.
- Reuses the parsers from `chat-language.js`: yes/no, 10-digit mobile, language
  detect/switch, and problem matching on Tamil stems. An "unsure" problem tie
  shows the 4 icon buttons instead of guessing.
- Supports "repeat", "go back", "start over", and "skip" (photo only). After 2
  no-speech retries, the mic-only step falls back to on-screen buttons / keypad.
- The voice page (`voice.html`) has large chat bubbles, a big mic button with a
  pulsing "listening…" indicator, `speechSynthesis` to read every question aloud
  (ta-IN / en-IN), `SpeechRecognition` for answers, a big on-screen number pad
  for the mobile step, 4 large icon buttons for the problem step, and a
  Yes/No (ஆம்/இல்லை) button pair. Everything works with buttons only if speech
  is unavailable.
- Location uses GPS and the same reverse-geocoding pattern as `app.js` (no
  duplicate code). The citizen confirms "Is this the right place?".
- The summary step calls `POST /api/analyze`, reads out the type, place and
  suggested priority, then asks "Shall I submit?". Submit uses the existing
  `POST /api/complaint` with the same fields as `app.js`. The 8-character
  reference code is spoken character-by-character.
- A big "Talk to the assistant / பேசி புகார் செய்" link was added to the login
  card on `index.html`; existing behaviour on `index.html` is unchanged.
- Tests: `tests/chat-flow.test.js` covers the full happy path in Tamil and
  English, go back, start over, no-speech fallback, an unsure problem, and an
  invalid mobile number.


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
