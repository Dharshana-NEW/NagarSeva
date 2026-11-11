// Shared term-matching for bilingual (Tamil/English) text. Pure functions, no DOM, so it can be
// unit-tested in Node and loaded by the browser as window.NagarSevaTermMatch.
//
// Matching rules (same as lib/analysis.js):
// - Tamil is agglutinative ("குழாயில்", "பள்ளத்தில்", "கசிகிறது"), so Tamil terms are written as
//   STEMS (no trailing virama "்") and matched as substrings. "குழாய்" would never match "குழாயில்".
// - English terms are matched at the START of a word, so "light" matches "lights"/"lighting"
//   but not "flight"/"slight"/"highlight", and "road" does not match "broad".
//   Terms listed in EXACT_ENGLISH must match the whole word ("tap" must not match "tape").
// - Text is NFC-normalised so typed text and speech-recognition output compare equal.

const EXACT_ENGLISH = new Set(["tap", "taps"]);

const ASCII_ONLY = /^[\x20-\x7e]+$/;

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const regexCache = new Map();
function englishRegex(term) {
  if (!regexCache.has(term)) {
    const tail = EXACT_ENGLISH.has(term) ? "(?![a-z])" : "";
    regexCache.set(term, new RegExp(`(?<![a-z])${escapeRegExp(term)}${tail}`));
  }
  return regexCache.get(term);
}

function hasTerm(text, term) {
  return ASCII_ONLY.test(term) ? englishRegex(term).test(text) : text.includes(term);
}

function includesAny(text, terms) {
  return terms.some((term) => hasTerm(text, term));
}

// NFC so typed text and speech-recognition output compare equal.
function normalizeText(value) {
  return String(value || "").normalize("NFC").trim().toLowerCase();
}

// Scores each key's term list against the text. Returns the winner, or "unsure" on a tie
// between two or more keys (a tie means the text genuinely points at more than one thing).
function bestMatch(text, termsByKey) {
  const scores = Object.entries(termsByKey).map(([key, terms]) => ({
    key,
    score: terms.reduce((total, term) => total + (hasTerm(text, term) ? 1 : 0), 0),
  }));
  const best = Math.max(...scores.map((item) => item.score));
  if (best <= 0) return { key: "", score: 0, tie: false };
  const leaders = scores.filter((item) => item.score === best);
  return { key: leaders[0].key, score: best, tie: leaders.length > 1 };
}

module.exports = { hasTerm, includesAny, normalizeText, bestMatch };
