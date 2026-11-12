// Bilingual chat layer for the citizen assistant: strings table, yes/no and phone-number
// parsing, language detect/switch, and problem-word matching on Tamil stems.
// Pure functions, no DOM, so it can be unit-tested in Node and loaded by the browser
// as window.NagarSevaChatLang.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.NagarSevaChatLang = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const { normalizeText, hasTerm, bestMatch } = require("./term-match");

  // ---------------------------------------------------------------- strings table
  const STRINGS = {
    en: {
      chooseLanguage: "Reply 1 for English, 2 for Tamil.",
      languageSet: "Language set to English.",
      askProblem: "What is the problem? Describe it in a sentence, or reply with a number:",
      askPhoto: "Send a photo if you have one, or reply 'no' / 'skip'.",
      askMobile: "What is your 10-digit mobile number?",
      askName: "What is your name?",
      askDescription: "Please describe the problem in a sentence.",
      askLocation: "Is this the right place? Say 'yes' to confirm.",
      confirmSummary: "Here is what I have. Reply 'yes' to submit or 'no' to start over:",
      submitted: "Thank you. Your complaint has been registered. Your reference number is:",
      submitting: "Submitting your complaint…",
      problemUnsure: "I heard two problems in that. Please pick one.",
      unsure: "Sorry, I did not understand. Reply 'help' to see what I can do.",
      help: "I can register a complaint (send 'complaint'), check a status (send 'status'), or switch language (send 'english' or 'tamil').",
      yes: "Yes",
      no: "No",
      invalidMobile: "That number does not look right. Reply with your 10-digit mobile number.",
      retryProblem: "Please describe the problem in a little more detail.",
    },
    ta: {
      chooseLanguage: "ஆங்கிலத்திற்கு 1, தமிழுக்கு 2 என பதிலளிக்கவும்.",
      languageSet: "மொழி தமிழாக மாற்றப்பட்டது.",
      askProblem: "பிரச்சனை என்ன? ஒரு வாக்கியத்தில் விவரிக்கவும், அல்லது எண்ணிட்டு பதிலளிக்கவும்:",
      askPhoto: "புகைப்படம் இருந்தால் அனுப்பவும், இல்லை எனில் 'இல்லை' அல்லது 'தவிர்' என பதிலளிக்கவும்.",
      askMobile: "உங்கள் 10 இலக்க கைபேசி எண்ணைப் பதிலளிக்கவும்.",
      askName: "உங்கள் பெயர் என்ன?",
      askDescription: "பிரச்சனையை ஒரு வாக்கியத்தில் விவரிக்கவும்.",
      askLocation: "இந்த இடம் சரியா? 'ஆம்' என உறுதிப்படுத்தவும்.",
      confirmSummary: "இதுதான் என்னிடம் உள்ளது. சமர்ப்பிக்க 'ஆம்' என்றும், மீண்டும் தொடங்க 'இல்லை' என்றும் பதிலளிக்கவும்:",
      submitted: "நன்றி. உங்கள் புகார் பதிவு செய்யப்பட்டது. உங்கள் குறிப்பு எண்:",
      submitting: "உங்கள் புகார் சமர்ப்பிக்கப்படுகிறது…",
      problemUnsure: "இதில் இரண்டு பிரச்சனைகள் கேட்கிறேன். ஒன்றைத் தேர்ந்தெடுக்கவும்.",
      unsure: "மன்னிக்கவும், புரியவில்லை. என்னால் என்ன செய்ய முடியும் என்பதற்கு 'உதவி' என பதிலளிக்கவும்.",
      help: "புகார் அளிக்க ('புகார்' என அனுப்பவும்), நிலையை அறிய ('நிலை' என அனுப்பவும்), அல்லது மொழி மாற்ற ('english' அல்லது 'tamil' என அனுப்பவும்).",
      yes: "ஆம்",
      no: "இல்லை",
      invalidMobile: "அந்த எண் சரியாக இல்லை. உங்கள் 10 இலக்க கைபேசி எண்ணைப் பதிலளிக்கவும்.",
      retryProblem: "பிரச்சனையை கொஞ்சம் விரிவாக விவரிக்கவும்.",
    },
  };

  function strings(lang) {
    return STRINGS[lang === "ta" ? "ta" : "en"];
  }

  // ---------------------------------------------------------------- parsers
  // Yes/no: words, Tamil words, and the common single-letter shorthand "y"/"n".
  const YES = /^(y|yes|yeah|ok|okay|sure|confirm|s|haan|ஆம்|ஆமாம்|சரி|ஓகே)$/i;
  const NO = /^(n|no|nope|never|cancel|இல்லை|இல்ல|வேண்டாம்)$/i;

  // Returns "yes" | "no" | null
  function parseYesNo(text) {
    const value = normalizeText(text).replace(/[.!?]+$/, "");
    if (YES.test(value)) return "yes";
    if (NO.test(value)) return "no";
    return null;
  }

  // 10-digit Indian mobile: optionally prefixed by +91 / 91 / 0, digits may be
  // separated by spaces or dashes. Returns the 10 digits, or null.
  function parseMobileNumber(text) {
    const value = normalizeText(text).replace(/[.!,;]+$/, "");
    const match = value.match(/^(?:(?:\+?91|0)[\s-]*)?([6-9]\d{4})[\s-]?(\d{5})$/);
    if (!match) return null;
    return match[1] + match[2];
  }

  // ---------------------------------------------------------------- language detect / switch
  // Tamil Unicode block is enough to detect the language of a sentence.
  const TAMIL = /[\u0B80-\u0BFF]/;

  function detectLanguage(text) {
    return TAMIL.test(String(text || "")) ? "ta" : "en";
  }

  function switchLanguage(text, current) {
    const value = normalizeText(text);
    if (/^(1|english|en|ஆங்கிலம்)$/.test(value)) return "en";
    if (/^(2|tamil|ta|தமிழ்|தமிழ)$/.test(value)) return "ta";
    return null;
  }

  // ---------------------------------------------------------------- problem matching
  // Tamil terms are STEMS (no trailing virama) so inflected forms match:
  // "குழாயில்", "பள்ளத்தில்", "கசிகிறது". On a tie the matcher returns "unsure"
  // rather than guessing from object key order.
  const PROBLEM_TERMS = {
    garbage: ["garbage", "rubbish", "trash", "waste", "dump", "bin overflow", "குப்பை", "கழிவ"],
    water: ["water", "leak", "pipe", "burst", "tap", "taps", "கசி", "குழாய", "தண்ணீர", "நீர", "குடிநீர"],
    road: ["road", "pothole", "pavement", "crack", "asphalt", "சாலை", "பள்ளம்", "பள்ளத்", "குழி"],
    streetlight: [
      "streetlight", "street light", "street lamp", "lamp", "light", "bulb", "dark",
      "விளக்", "இருட்டு", "எரியவில்ல",
    ],
  };

  // Returns { problem, confidence } where confidence is "matched" | "unsure" | "none".
  //  matched -> exactly one problem leads
  //  unsure  -> two or more problems tie (the caller should ask the citizen to clarify)
  //  none    -> no problem words at all
  function matchProblem(text) {
    const normalized = normalizeText(text);
    const { key, score, tie } = bestMatch(normalized, PROBLEM_TERMS);
    if (score === 0) return { problem: "", confidence: "none" };
    if (tie) return { problem: "", confidence: "unsure" };
    return { problem: key, confidence: "matched" };
  }

  return {
    STRINGS,
    strings,
    parseYesNo,
    parseMobileNumber,
    detectLanguage,
    switchLanguage,
    matchProblem,
  };
});
