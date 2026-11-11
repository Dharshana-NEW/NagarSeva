const test = require("node:test");
const assert = require("node:assert/strict");
const chat = require("../public/chat-language");
const { hasTerm, normalizeText, bestMatch } = require("../public/term-match");

// ---------------------------------------------------------------- strings table
test("strings table has every key in both languages", () => {
  for (const [lang, table] of Object.entries(chat.STRINGS)) {
    assert.equal(table.yes.length > 0, true, `${lang}.yes`);
  }
  assert.deepEqual(Object.keys(chat.STRINGS.en).sort(), Object.keys(chat.STRINGS.ta).sort());
});

test("strings() falls back to English for unknown languages", () => {
  assert.equal(chat.strings("ta"), chat.STRINGS.ta);
  assert.equal(chat.strings("en"), chat.STRINGS.en);
  assert.equal(chat.strings("xx"), chat.STRINGS.en);
});

// ---------------------------------------------------------------- yes / no parser
test("yes/no parser accepts words, Tamil words and shorthand", () => {
  for (const word of ["yes", "Yes.", "y", "ok", "OKAY", "sure", "ஆம்", "சரி", "ஆமாம்"]) {
    assert.equal(chat.parseYesNo(word), "yes", word);
  }
  for (const word of ["no", "N", "nope", "cancel", "இல்லை", "வேண்டாம்", "இல்ல"]) {
    assert.equal(chat.parseYesNo(word), "no", word);
  }
});

test("yes/no parser rejects sentences and unknown words", () => {
  assert.equal(chat.parseYesNo("yes please submit my complaint"), null);
  assert.equal(chat.parseYesNo("maybe"), null);
  assert.equal(chat.parseYesNo(""), null);
  // A yes word inside a longer reply is not a confirmation.
  assert.equal(chat.parseYesNo("என் புகார் இல்லை என நினைக்கிறேன்"), null);
});

// ---------------------------------------------------------------- 10-digit number parser
test("10-digit mobile numbers parse with optional country code and separators", () => {
  assert.equal(chat.parseMobileNumber("9876543210"), "9876543210");
  assert.equal(chat.parseMobileNumber("+91 98765 43210"), "9876543210");
  assert.equal(chat.parseMobileNumber("0-98765-43210"), "9876543210");
  assert.equal(chat.parseMobileNumber("919876543210"), "9876543210");
  assert.equal(chat.parseMobileNumber("  +91 9876543210.  "), "9876543210");
});

test("invalid mobile numbers are rejected", () => {
  assert.equal(chat.parseMobileNumber("1234567890"), null); // must start 6-9
  assert.equal(chat.parseMobileNumber("98765432"), null); // 8 digits
  assert.equal(chat.parseMobileNumber("98765432101"), null); // 11 digits
  assert.equal(chat.parseMobileNumber("my number is 9876543210"), null);
  assert.equal(chat.parseMobileNumber(""), null);
});

// ---------------------------------------------------------------- language detect / switch
test("detects language from Tamil Unicode characters", () => {
  assert.equal(chat.detectLanguage("சாலையில் தண்ணீர் கசிகிறது"), "ta");
  assert.equal(chat.detectLanguage("water is leaking on the road"), "en");
  assert.equal(chat.detectLanguage("call 9876543210"), "en");
  assert.equal(chat.detectLanguage(""), "en");
});

test("switchLanguage accepts numbers and words and ignores other text", () => {
  assert.equal(chat.switchLanguage("1", "ta"), "en");
  assert.equal(chat.switchLanguage("english", "ta"), "en");
  assert.equal(chat.switchLanguage("2", "en"), "ta");
  assert.equal(chat.switchLanguage("தமிழ்", "en"), "ta");
  assert.equal(chat.switchLanguage("TAMIL", "en"), "ta");
  assert.equal(chat.switchLanguage("what is the status?", "en"), null);
  assert.equal(chat.switchLanguage("", "en"), null);
});

// ---------------------------------------------------------------- problem matching on Tamil stems
test("Tamil inflected forms match their stems", () => {
  assert.equal(chat.matchProblem("சாலையில் தண்ணீர் கசிகிறது").problem, "water");
  assert.equal(chat.matchProblem("சாலையில் பள்ளம் இருக்கிறது").problem, "road");
  assert.equal(chat.matchProblem("தெருவிளக்கு எரியவில்லை").problem, "streetlight");
  assert.equal(chat.matchProblem("பாதையில் குப்பை நிரம்பியது").problem, "garbage");
});

test("English problems match at word starts, not inside words", () => {
  assert.equal(chat.matchProblem("Water is leaking from the pipe").problem, "water");
  assert.equal(chat.matchProblem("There is a pothole on my street").problem, "road");
  assert.equal(chat.matchProblem("The streetlight is not working").problem, "streetlight");
  // "flight" must not match "light", "broad" must not match "road".
  assert.equal(chat.matchProblem("My flight was delayed").confidence, "none");
  assert.equal(chat.matchProblem("A broad tree shades the street").confidence, "none");
});

test("a tie between two problems returns 'unsure', not a guess", () => {
  // One water term and one road term: neither leads.
  const mixed = "சாலையில் குழாயில் பிரச்சனை";
  const result = chat.matchProblem(mixed);
  assert.equal(result.confidence, "unsure");
  assert.equal(result.problem, "");
});

test("text without any problem words returns 'none'", () => {
  assert.deepEqual(chat.matchProblem("hello there"), { problem: "", confidence: "none" });
  assert.deepEqual(chat.matchProblem(""), { problem: "", confidence: "none" });
});

// ---------------------------------------------------------------- term-match shared helpers
test("normalizeText applies NFC so typed and composed text compare equal", () => {
  const composed = "\u0BB9\u0BCD\u0BB0\u0BC0"; // ஹ + ீ built from two code points
  const precomposed = "\u0BB9\u0BCD\u0BB0\u0BC0".normalize("NFC");
  assert.equal(normalizeText(composed), normalizeText(precomposed));
});

test("hasTerm matches Tamil by substring and English by word start", () => {
  assert.equal(hasTerm("குழாயில் தண்ணீர்", "குழாய"), true);
  assert.equal(hasTerm("the lights are out", "light"), true);
  assert.equal(hasTerm("a slight delay", "light"), false);
  assert.equal(hasTerm("broad street", "road"), false);
  assert.equal(hasTerm("the tap is broken", "tap"), true);
  assert.equal(hasTerm("sticky tape", "tap"), false);
});

test("bestMatch reports ties explicitly", () => {
  const terms = { a: ["road"], b: ["water"] };
  assert.equal(bestMatch("road", terms).key, "a");
  assert.equal(bestMatch("road water", terms).tie, true);
  assert.equal(bestMatch("nothing", terms).score, 0);
});
