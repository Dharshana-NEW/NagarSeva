// Module 2: Tamil & English conversation layer for the voice chatbot.
// Pure module (no DOM) so it is unit-testable in Node and loadable in the browser as
// window.NagarSevaChatLanguage. All strings are human-written; no machine translation.
//
// Speech input is messy: Tamil words arrive inflected ("குழாயில்", "பள்ளத்தில்"), numbers may be
// spoken as words ("எட்டு ஏழு ஆறு...") or digits ("9876543210"), and recognition output can differ
// in Unicode form from typed text. Everything here matches on Tamil STEMS and normalises to NFC,
// the same way lib/analysis.js does.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.NagarSevaChatLanguage = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const { normalizeText, includesAny } =
    typeof require === "function" ? require("./term-match") : window.NagarSevaTermMatch;

  // ── One translation table for every chatbot question, confirmation, error and reply ──
  const STRINGS = {
    en: {
      chooseLanguage: "Which language shall we speak? Tamil or English?",
      languageChosen: "Thank you. I will speak English.",
      languageSwitched: "Switched to English.",
      askName: "What is your name?",
      askMobile: "What is your 10-digit mobile number? Say the digits, or use the number pad.",
      mobileRepeat: "You said {mobile}. Is that correct?",
      mobileInvalid: "I need all 10 digits of your mobile number. Let us try again.",
      askProblem: "What is the problem? Garbage, water, road, or streetlight?",
      problemOptions: "Please choose one: garbage, water, road, or streetlight.",
      problemChosen: "You chose {problem}.",
      askDescription: "Please describe the problem in your own words after the beep.",
      askLocation: "Finding your location…",
      locationConfirm: "Is this the right place? {address}",
      locationConfirmCoords: "I found your location. Is this the right place?",
      locationYes: "Location saved.",
      locationNo: "Let us find your location again.",
      locationError: "I could not get your location. You can pick it on the map.",
      askPhoto: "Would you like to add a photo of the problem?",
      photoSkip: "No problem, we can skip the photo.",
      summary: "Here is your complaint: {problem}. {description} At {address}. Suggested priority: {priority}. Shall I submit it?",
      submitConfirm: "Shall I submit the complaint?",
      submitted: "Your complaint is submitted. Your complaint number is {code}. You can ask about it later. Thank you!",
      submitFailed: "I could not submit the complaint. Please try again.",
      notHeard: "Sorry, I did not hear that. Please say it again.",
      notUnderstood: "Sorry, I did not understand. Please say it again.",
      goBack: "Going back one step.",
      startOver: "Starting over.",
      yes: "Yes",
      no: "No",
      repeat: "Repeat",
      goBackBtn: "Go back",
      startOverBtn: "Start over",
      listenBtn: "Tap to speak",
      listening: "Listening…",
      garbage: "garbage",
      water: "water",
      road: "road",
      streetlight: "streetlight",
      high: "High",
      medium: "Medium",
      low: "Low",
      confirmSummary: "Here is your complaint. Reply 'yes' to submit or 'no' to start over.",
      submitting: "Submitting your complaint…",
      problemUnsure: "I heard two problems in that. Please choose one.",
      invalidMobile: "That number does not look right. Please give your 10-digit mobile number.",
      retryProblem: "Please describe the problem a little more.",
      unsure: "Sorry, I did not understand. Please say it again.",
    },
    ta: {
      chooseLanguage: "எந்த மொழியில் பேசலாம்? தமிழா ஆங்கிலமா?",
      languageChosen: "நன்றி. நான் தமிழில் பேசுகிறேன்.",
      languageSwitched: "தமிழுக்கு மாறிவிட்டோம்.",
      askName: "உங்கள் பெயர் என்ன?",
      askMobile: "உங்கள் 10 இலக்க கைபேசி எண்ணைச் சொல்லுங்கள், அல்லது எண்களை அழுத்துங்கள்.",
      mobileRepeat: "நீங்கள் சொன்னது {mobile}. சரியா?",
      mobileInvalid: "கைபேசி எண்ணின் முழு 10 இலக்கங்களும் வேண்டும். மீண்டும் முயற்சிக்கலாம்.",
      askProblem: "என்ன பிரச்சனை? குப்பையா, தண்ணீரா, சாலையா, தெருவிளக்கா?",
      problemOptions: "ஒன்றைத் தேர்ந்தெடுங்கள்: குப்பை, தண்ணீர், சாலை, தெருவிளக்கு.",
      problemChosen: "நீங்கள் தேர்ந்தெடுத்தது {problem}.",
      askDescription: "பிரச்சனையை உங்கள் சொல்லில் விவரிக்கவும்.",
      askLocation: "உங்கள் இடத்தைக் கண்டறிகிறேன்…",
      locationConfirm: "இது சரியான இடமா? {address}",
      locationConfirmCoords: "உங்கள் இடம் கிடைத்தது. இது சரியான இடமா?",
      locationYes: "இடம் சேமிக்கப்பட்டது.",
      locationNo: "இடத்தை மீண்டும் கண்டறிகிறோம்.",
      locationError: "இடத்தைப் பெற முடியவில்லை. வரைபடத்தில் தேர்ந்தெடுக்கலாம்.",
      askPhoto: "பிரச்சனையின் படத்தைச் சேர்க்கவேண்டுமா?",
      photoSkip: "பரவாயில்லை, படம் இல்லாமல் தொடரலாம்.",
      summary: "உங்கள் புகார்: {problem}. {description} இடம்: {address}. முன்னுரிமை: {priority}. சமர்ப்பிக்கட்டுமா?",
      submitConfirm: "புகாரைச் சமர்ப்பிக்கட்டுமா?",
      submitted: "உங்கள் புகார் சமர்ப்பிக்கப்பட்டது. உங்கள் புகார் எண் {code}. பின்னர் கேட்கலாம். நன்றி!",
      submitFailed: "புகாரைச் சமர்ப்பிக்க முடியவில்லை. மீண்டும் முயற்சிக்கவும்.",
      notHeard: "மன்னிக்கவும், கேட்கவில்லை. மீண்டும் சொல்லுங்கள்.",
      notUnderstood: "மன்னிக்கவும், புரியவில்லை. மீண்டும் சொல்லுங்கள்.",
      goBack: "ஒரு படி பின்செல்கிறோம்.",
      startOver: "மீண்டும் தொடங்குகிறோம்.",
      yes: "ஆம்",
      no: "இல்லை",
      repeat: "மீண்டும் சொல்",
      goBackBtn: "பின் செல்",
      startOverBtn: "மீண்டும் தொடங்கு",
      listenBtn: "பேச அழுத்து",
      listening: "கேட்கிறது…",
      garbage: "குப்பை",
      water: "தண்ணீர்",
      road: "சாலை",
      streetlight: "தெருவிளக்கு",
      high: "அதிகம்",
      medium: "நடுத்தரம்",
      low: "குறைவு",
      confirmSummary: "உங்கள் புகார் இதோ. சமர்ப்பிக்க 'ஆம்' எனவும், மீண்டும் தொடங்க 'இல்லை' எனவும் சொல்லுங்கள்.",
      submitting: "உங்கள் புகார் சமர்ப்பிக்கப்படுகிறது…",
      problemUnsure: "இதில் இரண்டு பிரச்சனைகள் கேட்கிறேன். ஒன்றைத் தேர்ந்தெடுங்கள்.",
      invalidMobile: "அந்த எண் சரியாக இல்லை. உங்கள் 10 இலக்க கைபேசி எண்ணைச் சொல்லுங்கள்.",
      retryProblem: "பிரச்சனையை கொஞ்சம் விரிவாக விவரிக்கவும்.",
      unsure: "மன்னிக்கவும், புரியவில்லை. மீண்டும் சொல்லுங்கள்.",
    },
  };

  function t(language, key, values) {
    let text = STRINGS[language]?.[key] ?? STRINGS.en[key] ?? key;
    Object.entries(values || {}).forEach(([name, value]) => {
      text = text.split(`{${name}}`).join(String(value));
    });
    return text;
  }

  // ── Script detection: answer in the language the citizen just used ──
  const TAMIL_SCRIPT = /[\u0B80-\u0BFF]/;
  function detectLanguage(text) {
    return TAMIL_SCRIPT.test(String(text || "")) ? "ta" : "en";
  }

  // ── Yes / no ──
  // Stems only: "ஆமா", "ஆம்", "சரியா", "வேண்டாம்", "இல்லை" (inflections keep the stem).
  const YES_TERMS = ["yes", "yeah", "correct", "right", "ok", "okay", "sure", "confirm",
    "ஆம்", "ஆம", "சரி", "ஓகே", "ஒகே", "உண்மை", "சேர்"];
  const NO_TERMS = ["no", "not", "wrong", "never", "cancel",
    "இல்ல", "இல்லை", "வேண்டா", "வேண்டாம்", "தவறு", "ரத்து", "சரிஇல்ல"];
  // "சரி" is yes on its own, but "சரிஇல்லை"/"சரியான இடம் இல்லை" must not become a yes.
  function parseYesNo(text) {
    const value = normalizeText(text);
    if (!value) return null;
    if (includesAny(value, NO_TERMS)) return "no";
    if (includesAny(value, YES_TERMS)) return "yes";
    return null;
  }

  // ── Spoken / typed mobile numbers ──
  const DIGIT_WORDS = {
    en: { zero: "0", oh: "0", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9" },
    // Tamil spoken digits, including common recognition variants.
    ta: { பூஜ்ஜியம்: "0", சுழியம்: "0", ஒன்று: "1", ஒண்ணு: "1", இரண்டு: "2", ரெண்டு: "2", மூன்று: "3", மூனு: "3", நான்கு: "4", நாலு: "4", ஐந்து: "5", ஐஞ்சு: "5", ஆறு: "6", ஏழு: "7", ஏழ்து: "7", எட்டு: "8", எட்ட: "8", ஒன்பது: "9", ஒம்பது: "9" },
  };
  const DIGIT_WORDS_ALL = { ...DIGIT_WORDS.en, ...DIGIT_WORDS.ta };

  // Returns a 10-digit string when the sentence contains one (spoken words or digits), else "".
  // "nine eight seven six five four three two one zero" and "9876543210" both work.
  function parseMobileNumber(text) {
    const value = normalizeText(text);

    const digits = value.replace(/[^0-9]/g, "");
    if (/^[6-9]\d{9}$/.test(digits)) return digits;

    // A word can occur more than once ("...ஒன்று" twice), so collect every occurrence.
    const escapeForRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const words = [];
    for (const [word, digit] of Object.entries(DIGIT_WORDS.ta)) {
      const pattern = new RegExp(escapeForRegex(word), "g");
      let match;
      while ((match = pattern.exec(value))) words.push({ index: match.index, word });
    }
    for (const [word, digit] of Object.entries(DIGIT_WORDS.en)) {
      const pattern = new RegExp(`(?<![a-z])${escapeForRegex(word)}(?![a-z])`, "g");
      let match;
      while ((match = pattern.exec(value))) words.push({ index: match.index, word });
    }
    // Two variants can match the same spot: keep the longest word per position.
    const byIndex = new Map();
    for (const item of words.sort((a, b) => b.word.length - a.word.length)) {
      if (!byIndex.has(item.index)) byIndex.set(item.index, DIGIT_WORDS_ALL[item.word]);
    }
    if (byIndex.size < 10) return "";
    const number = [...byIndex.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([, digit]) => digit)
      .join("");
    return /^[6-9]\d{9}$/.test(number) ? number : "";
  }

  // ── Language choice / switch ──
  const TAMIL_LANGUAGE = ["tamil", "தமிழ்", "தமிழ", "தமிழுக்கு", "தமிழில்"];
  const ENGLISH_LANGUAGE = ["english", "inglish", "ஆங்கிலம்", "ஆங்கிலத்த", "இங்கிலீஷ்"];
  // Returns "ta", "en" or null. "switch to Tamil" and plain "தமிழ்" both work.
  function parseLanguageChoice(text) {
    const value = normalizeText(text);
    if (!value) return null;
    if (includesAny(value, TAMIL_LANGUAGE)) return "ta";
    if (includesAny(value, ENGLISH_LANGUAGE)) return "en";
    return null;
  }

  // ── Problem words (stems, same approach as lib/analysis.js) ──
  const PROBLEM_TERMS = {
    garbage: ["garbage", "rubbish", "trash", "waste", "dump", "குப்பை", "கழிவ", "குப்பைய"],
    water: ["water", "leak", "tap", "pipe", "தண்ணீர", "தண்ணிய", "நீர", "கசி", "குழாய", "தண்ணீர்"],
    road: ["road", "pothole", "pavement", "சாலை", "பள்ளம்", "பள்ளத்", "குழி", "றோடு"],
    streetlight: ["streetlight", "street light", "lamp", "light", "bulb", "விளக்", "விளக்கு", "இருட்டு", "எரியவில்ல"],
  };
  // Returns "garbage" | "water" | "road" | "streetlight" | null.
  // The type with the most matched words wins; on a tie ("பள்ளத்தில் தண்ணீர் தேங்குகிறது" is both
  // road and water) the answer is null and the chatbot shows the 4 icon buttons instead of guessing.
  function parseProblem(text) {
    const value = normalizeText(text);
    if (!value) return null;
    const scores = Object.entries(PROBLEM_TERMS).map(([problem, terms]) => ({
      problem,
      score: terms.reduce((total, term) => total + (value.includes(term) ? 1 : 0), 0),
    }));
    const best = Math.max(0, ...scores.map((item) => item.score));
    if (!best) return null;
    const leaders = scores.filter((item) => item.score === best);
    return leaders.length === 1 ? leaders[0].problem : null;
  }

  // ── Conversation commands ──
  const REPEAT_TERMS = ["repeat", "again", "மீண்டும்", "திரும்ப"];
  const BACK_TERMS = ["back", "previous", "பின்", "பின்ன", "முன்ன"];
  const RESTART_TERMS = ["start over", "restart", "begin again", "மீண்டும் தொடங்க", "ஆரம்பம்"];
  function parseCommand(text) {
    const value = normalizeText(text);
    if (!value) return null;
    if (includesAny(value, RESTART_TERMS)) return "restart";
    if (includesAny(value, BACK_TERMS)) return "back";
    if (includesAny(value, REPEAT_TERMS)) return "repeat";
    return null;
  }

  return { STRINGS, t, detectLanguage, parseYesNo, parseMobileNumber, parseLanguageChoice, parseProblem, parseCommand };
});
