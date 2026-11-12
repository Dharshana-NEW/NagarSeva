const test = require("node:test");
const assert = require("node:assert/strict");
const chatLanguage = require("../public/chat-language");

const t = (key, values, language = "en") => chatLanguage.t(language, key, values);

// ---- Translation table: every UI string exists in both languages ----
test("every string key exists in English and Tamil", () => {
  const keys = Object.keys(chatLanguage.STRINGS.en);
  assert.ok(keys.length > 30);
  assert.deepEqual(Object.keys(chatLanguage.STRINGS.ta).sort(), keys.sort());
  for (const key of keys) {
    assert.ok(chatLanguage.STRINGS.en[key].length > 0, `empty EN string: ${key}`);
    assert.ok(chatLanguage.STRINGS.ta[key].length > 0, `empty TA string: ${key}`);
  }
});

test("string placeholders are filled", () => {
  assert.equal(t("mobileRepeat", { mobile: "9876543210" }), "You said 9876543210. Is that correct?");
  assert.equal(t("mobileRepeat", { mobile: "9876543210" }, "ta"), "நீங்கள் சொன்னது 9876543210. சரியா?");
  assert.equal(t("problemChosen", { problem: "குப்பை" }, "ta"), "நீங்கள் தேர்ந்தெடுத்தது குப்பை.");
});

// ---- Script detection ----
test("detects Tamil script vs Latin", () => {
  assert.equal(chatLanguage.detectLanguage("வணக்கம்"), "ta");
  assert.equal(chatLanguage.detectLanguage("hello there"), "en");
  assert.equal(chatLanguage.detectLanguage(""), "en");
});

// ---- Yes / no, including Tamil inflected forms ----
test("parses English yes/no", () => {
  assert.equal(chatLanguage.parseYesNo("Yes, that is correct"), "yes");
  assert.equal(chatLanguage.parseYesNo("no"), "no");
  assert.equal(chatLanguage.parseYesNo("wrong place"), "no");
  assert.equal(chatLanguage.parseYesNo("maybe"), null);
  assert.equal(chatLanguage.parseYesNo(""), null);
});

test("parses Tamil yes/no with inflections", () => {
  assert.equal(chatLanguage.parseYesNo("ஆம்"), "yes");
  assert.equal(chatLanguage.parseYesNo("ஆமா, சரியான இடம்"), "yes");
  assert.equal(chatLanguage.parseYesNo("சரி"), "yes");
  assert.equal(chatLanguage.parseYesNo("இல்லை"), "no");
  assert.equal(chatLanguage.parseYesNo("வேண்டாம்"), "no");
  assert.equal(chatLanguage.parseYesNo("சரியான இடம் இல்லை"), "no");
});

// ---- Spoken mobile numbers: digits and Tamil/English number words ----
test("accepts a typed 10-digit number", () => {
  assert.equal(chatLanguage.parseMobileNumber("9876543210"), "9876543210");
  assert.equal(chatLanguage.parseMobileNumber("my number is 98765 43210"), "9876543210");
  assert.equal(chatLanguage.parseMobileNumber("12345"), "");
  assert.equal(chatLanguage.parseMobileNumber("1324679387"), "");
});

test("accepts English spoken digits", () => {
  assert.equal(
    chatLanguage.parseMobileNumber("nine eight seven six five four three two one zero"),
    "9876543210");
  assert.equal(
    chatLanguage.parseMobileNumber("nine one two three four five six seven eight nine"),
    "9123456789");
});

test("accepts Tamil spoken digits", () => {
  assert.equal(
    chatLanguage.parseMobileNumber("ஒன்பது எட்டு ஏழு ஆறு ஐந்து நான்கு மூன்று இரண்டு ஒன்று பூஜ்ஜியம்"),
    "9876543210");
  // Common colloquial recognition variants: ஒம்பது, ரெண்டு, ஐஞ்சு, நாலு, மூனு
  assert.equal(
    chatLanguage.parseMobileNumber("ஒம்பது ஒன்று ரெண்டு மூனு நாலு ஐஞ்சு ஆறு ஏழு எட்டு ஒன்று"),
    "9123456781");
});

// ---- Language choice and switching ----
test("parses language choice by voice in both languages", () => {
  assert.equal(chatLanguage.parseLanguageChoice("Tamil"), "ta");
  assert.equal(chatLanguage.parseLanguageChoice("தமிழ்"), "ta");
  assert.equal(chatLanguage.parseLanguageChoice("தமிழுக்கு மாறு"), "ta");
  assert.equal(chatLanguage.parseLanguageChoice("switch to English"), "en");
  assert.equal(chatLanguage.parseLanguageChoice("ஆங்கிலம்"), "en");
  assert.equal(chatLanguage.parseLanguageChoice("what is the problem"), null);
});

// ---- Problem words with Tamil stems ----
test("maps spoken problems to types, including inflected Tamil", () => {
  assert.equal(chatLanguage.parseProblem("garbage has overflowed"), "garbage");
  assert.equal(chatLanguage.parseProblem("குப்பை நிரம்பி உள்ளது"), "garbage");
  assert.equal(chatLanguage.parseProblem("குழாயில் தண்ணீர் கசிகிறது"), "water");
  assert.equal(chatLanguage.parseProblem("water is leaking"), "water");
  assert.equal(chatLanguage.parseProblem("சாலையில் பள்ளம்"), "road");
  assert.equal(chatLanguage.parseProblem("பள்ளத்தில் தண்ணீர் தேங்குகிறது"), "road");
  assert.equal(chatLanguage.parseProblem("தெருவில் விளக்கு எரியவில்லை"), "streetlight");
  assert.equal(chatLanguage.parseProblem("street light is not working"), "streetlight");
  assert.equal(chatLanguage.parseProblem("my name is Ravi"), null);
});

// ---- Voice commands ----
test("parses repeat, back and start-over commands", () => {
  assert.equal(chatLanguage.parseCommand("could you repeat that"), "repeat");
  assert.equal(chatLanguage.parseCommand("மீண்டும் சொல்லுங்கள்"), "repeat");
  assert.equal(chatLanguage.parseCommand("go back"), "back");
  assert.equal(chatLanguage.parseCommand("பின் செல்"), "back");
  assert.equal(chatLanguage.parseCommand("start over"), "restart");
  assert.equal(chatLanguage.parseCommand("மீண்டும் தொடங்கு"), "restart");
  assert.equal(chatLanguage.parseCommand("Ravi"), null);
});
