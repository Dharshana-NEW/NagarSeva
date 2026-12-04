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
      askMenu: "Do you want to report a problem or check a complaint?",
      menuReportBtn: "Report a problem",
      menuStatusBtn: "Check status",
      askStatusCode: "Say your 8-character reference code, or your 10-digit mobile number.",
      statusLooking: "One moment, I am checking…",
      statusReply: "{text}",
      statusNotFound: "I could not find a complaint for those details. Say the reference code or the mobile number again.",
      statusGiveUp: "I still could not find it. Let us go back to the main menu.",
      askAnythingElse: "Anything else?",
      againCheckBtn: "Check another",
      againReportBtn: "Report a problem",
      againDoneBtn: "Done",
      statusLead: "Your {problem} complaint is {status}.",
      statusPending: "still pending",
      statusInProgress: "in progress",
      statusResolved: "resolved",
      statusPriority: "Suggested priority: {priority}.",
      statusNote: "Note: {note}.",
      statusVerifiedYes: "The fix has been verified.",
      statusVerifiedNo: "The fix has not been verified yet.",
      statusListLead: "Your latest complaints:",
      statusCode: "Your reference code is {code}.",
      helpLanguage: "Say Tamil or English, or tap a language button.",
      helpMenu: "Say 'report a problem' to file a new complaint, or 'check status' to hear about one you already filed.",
      helpName: "Say your name after the beep.",
      helpMobile: "Say the 10 digits of your mobile number, or use the number pad.",
      helpProblem: "Say garbage, water, road, or streetlight. You can also tap one of the four pictures.",
      helpDescription: "Describe the problem in your own words after the beep.",
      helpLocation: "We use your location so staff can find the problem. Say yes to allow it, or pick the place on the map.",
      helpPhoto: "A photo helps staff act faster, but it is optional. Say skip if you do not have one.",
      helpSummary: "I will read the summary. Say yes to submit, or no to file the complaint again.",
      helpSubmitted: "Your complaint is filed. Say the reference code any time to check its status.",
      helpStatusQuery: "Say the 8-character reference code from your confirmation, or the 10-digit mobile number you used.",
      helpAnythingElse: "Say 'check another' for a different complaint, 'report a problem' for a new one, or 'done' to finish.",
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
      askMenu: "புது புகார் அளிக்கவா வேண்டும், அல்லது ஏற்கனவே அளித்த புகாரின் நிலையை அறியவா வேண்டும்?",
      menuReportBtn: "புகார் அளிக்க",
      menuStatusBtn: "நிலை அறிய",
      askStatusCode: "உங்கள் 8 எழுத்த புகார் குறியீட்டையோ, அல்லது புகார் அளிக்கப் பயன்படுத்திய 10 இலக்க கைபேசி எண்ணையோ சொல்லுங்கள்.",
      statusLooking: "ஒரு நிமிடம், தேடிப்பார்க்கிறேன்…",
      statusReply: "{text}",
      statusNotFound: "அந்த விவரங்களுக்கு புகார் எதுவும் கிடைக்கவில்லை. புகார் குறியீட்டையோ கைபேசி எண்ணையோ மீண்டும் சொல்லுங்கள்.",
      statusGiveUp: "புகார் கிடைக்கவில்லை. முதன்மைப் பட்டியலுக்கே திரும்புவோம்.",
      askAnythingElse: "வேறு எதாவது வேண்டுமா?",
      againCheckBtn: "இன்னொரு புகார் நிலை",
      againReportBtn: "புகார் அளிக்க",
      againDoneBtn: "முடிந்தது",
      statusLead: "உங்கள் {problem} புகார் இப்போது {status}.",
      statusPending: "நிலுவையில் உள்ளது",
      statusInProgress: "நடைபெறுகிறது",
      statusResolved: "தீர்க்கப்பட்டது",
      statusPriority: "பரிந்துரைக்கப்பட்ட முன்னுரிமை: {priority}.",
      statusNote: "குறிப்பு: {note}.",
      statusVerifiedYes: "இந்த தீர்வு சரிபார்க்கப்பட்டது.",
      statusVerifiedNo: "இந்த தீர்வு இன்னும் சரிபார்க்கப்படவில்லை.",
      statusListLead: "உங்கள் சமீபத்திய புகார்கள்:",
      statusCode: "உங்கள் புகார் குறியீடு {code}.",
      helpLanguage: "தமிழ் அல்லது ஆங்கிலம் என்று சொல்லுங்கள், அல்லது மொழி பொத்தானை அழுத்துங்கள்.",
      helpMenu: "புது புகார் அளிக்க 'புகார் அளிக்க' என்றும், அளித்த புகாரின் நிலையை அறிய 'நிலை அறிய' என்றும் சொல்லுங்கள்.",
      helpName: "பீப்பியன் பிறகு உங்கள் பெயரைச் சொல்லுங்கள்.",
      helpMobile: "உங்கள் கைபேசி எண்ணின் 10 இலக்கங்களையும் சொல்லுங்கள், அல்லது எண் பலகையைப் பயன்படுத்துங்கள்.",
      helpProblem: "குப்பை, தண்ணீர், சாலை, தெருவிளக்கு என்று சொல்லுங்கள். நான்கு படங்களில் ஒன்றையும் அழுத்தலாம்.",
      helpDescription: "பீப்பியன் பிறகு பிரச்சனையை உங்கள் சொல்லில் விவரிக்கவும்.",
      helpLocation: "பணியாளர்கள் பிரச்சனையைக் கண்டுபிடிக்க இடம் தேவை. அனுமதிக்க 'ஆம்' என்று சொல்லுங்கள், அல்லது வரைபடத்தில் இடத்தைத் தேர்ந்தெடுங்கள்.",
      helpPhoto: "படம் இருந்தால் பணியாளர்கள் விரைவாக நடவடிக்கை எடுப்பார்கள். ஆனால் அது கட்டாயமில்லை; 'தவிர்' என்று சொல்லலாம்.",
      helpSummary: "சுருக்கத்தைப் படித்துக் காட்டுகிறேன். சமர்ப்பிக்க 'ஆம்' எனவும், மீண்டும் புகார் அளிக்க 'இல்லை' எனவும் சொல்லுங்கள்.",
      helpSubmitted: "உங்கள் புகார் பதிவாகிவிட்டது. நிலையை அறிய எப்போது வேண்டுமானாலும் புகார் குறியீட்டைச் சொல்லுங்கள்.",
      helpStatusQuery: "உறுதிச் செய்தியில் இருந்த 8 எழுத்த புகார் குறியீட்டையோ, அல்லது பயன்படுத்திய 10 இலக்க கைபேசி எண்ணையோ சொல்லுங்கள்.",
      helpAnythingElse: "வேறு புகாரை அறிய 'இன்னொரு புகார் நிலை' என்றும், புது புகாருக்கு 'புகார் அளிக்க' என்றும், முடிக்க 'முடிந்தது' என்றும் சொல்லுங்கள்.",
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

  // ── Menu choice: report a new problem vs check an existing complaint ──
  const MENU_REPORT_TERMS = ["report", "new complaint", "file", "lodge", "புகார்", "அளிக்க", "பதிவு"];
  const MENU_STATUS_TERMS = ["status", "check", "track", "நிலை", "அறிய", "தேடு"];
  // Returns "report" | "status" | null. Report wins on "report my complaint's status".
  function parseMenuChoice(text) {
    const value = normalizeText(text);
    if (!value) return null;
    if (includesAny(value, MENU_REPORT_TERMS)) return "report";
    if (includesAny(value, MENU_STATUS_TERMS)) return "status";
    return null;
  }

  // ── Reference code: the 8-character code shown to the citizen, or the full complaint ID ──
  // Returns the lowercase code/ID, or "" when the text has neither. A UUID wins over a bare code.
  function parseReferenceCode(text) {
    const value = normalizeText(text);
    const uuid = value.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
    if (uuid) return uuid[0].toLowerCase();
    const code = value.match(/(?<![0-9a-z])[0-9a-f]{8}(?![0-9a-z])/i);
    if (code) return code[0].toLowerCase();
    return "";
  }

  // ── Explicit help request: "help", "how", "உதவி" at any step ──
  const HELP_TERMS = ["help", "how", "guide", "உதவி", "எப்படி", "வழிகாட்டு"];
  function parseHelpRequest(text) {
    const value = normalizeText(text);
    if (!value) return false;
    return includesAny(value, HELP_TERMS);
  }

  // ── Plain-word status summaries for the spoken reply (pure, testable) ──
  const STATUS_KEYS = { pending: "statusPending", in_progress: "statusInProgress", resolved: "statusResolved" };
  const PRIORITY_KEYS = { High: "high", Medium: "medium", Low: "low" };
  function statusWord(language, status) {
    return STRINGS[language]?.[STATUS_KEYS[status]] || String(status || "");
  }
  function problemWord(language, problem) {
    return STRINGS[language]?.[problem] || String(problem || "");
  }
  // One complaint: type, plain-word status, optional priority, and for resolved complaints the
  // resolution note and whether the fix was verified. The reference code is spelled out slowly.
  function statusSummary(language, d) {
    const L = STRINGS[language] ? language : "en";
    let text = STRINGS[L].statusLead
      .split("{problem}").join(problemWord(L, d.problem))
      .split("{status}").join(statusWord(L, d.status));
    if (d.priority) {
      text += " " + STRINGS[L].statusPriority.split("{priority}").join(STRINGS[L][PRIORITY_KEYS[d.priority]] || d.priority);
    }
    if (d.status === "resolved") {
      if (d.note) text += " " + STRINGS[L].statusNote.split("{note}").join(d.note);
      text += " " + (d.verified ? STRINGS[L].statusVerifiedYes : STRINGS[L].statusVerifiedNo);
    }
    if (d.code) text += " " + STRINGS[L].statusCode.split("{code}").join(String(d.code).split("").join(" "));
    return text;
  }
  // Several complaints from the mobile lookup: type and status of the latest few only.
  function statusListSummary(language, items) {
    const L = STRINGS[language] ? language : "en";
    const lines = items.map((item, i) =>
      `${i + 1}. ${problemWord(L, item.problem)} — ${statusWord(L, item.status)}`);
    return `${STRINGS[L].statusListLead} ${lines.join(", ")}`;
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

  return {
    STRINGS, t, detectLanguage, parseYesNo, parseMobileNumber, parseLanguageChoice,
    parseProblem, parseCommand, parseMenuChoice, parseReferenceCode, parseHelpRequest,
    statusSummary, statusListSummary,
  };
});
