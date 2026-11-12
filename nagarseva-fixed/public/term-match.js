// Shared text-matching helpers used by the server analyzer (lib/analysis.js) and by browser
// chat modules. Matching rules:
// - Tamil is agglutinative ("குழாயில்", "பள்ளத்தில்", "கசிகிறது"), so Tamil terms are written as
//   STEMS (no trailing virama "்") and matched as substrings. "குழாய்" would never match "குழாயில்".
// - English terms are matched at the START of a word, so "light" matches "lights" but not
//   "flight"/"slight"/"highlight", and "road" does not match "broad".
// - Terms listed in EXACT_ENGLISH must match the whole word ("tap" must not match "tape").
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.NagarSevaTermMatch = factory();
})(typeof self !== "undefined" ? self : this, function () {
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

  function normalizeText(value) {
    // NFC so typed text and speech-recognition output compare equal.
    return String(value || "").normalize("NFC").trim().toLowerCase();
  }

  return { normalizeText, hasTerm, includesAny };
});
