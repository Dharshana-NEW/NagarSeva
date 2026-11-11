// Rule-based complaint analysis (possible cause + recommended action + suggested priority).
//
// Matching notes
// - Tamil is agglutinative ("குழாயில்", "பள்ளத்தில்", "கசிகிறது"), so Tamil terms are written as
//   STEMS (no trailing virama "்") and matched as substrings. "குழாய்" would never match "குழாயில்".
// - English terms are matched at the START of a word, so "light" matches "lights"/"lighting"
//   but not "flight"/"slight"/"highlight", and "road" does not match "broad".
//   Terms listed in EXACT_ENGLISH must match the whole word ("tap" must not match "tape").

const CATEGORIES = {
  garbage: {
    label: { en: "Garbage / waste", ta: "குப்பை / கழிவு" },
    terms: ["garbage", "rubbish", "trash", "waste", "dump", "bin overflow", "குப்பை", "கழிவ"],
    possibleCause: {
      en: "A missed collection or an overflowing bin may be causing the waste buildup.",
      ta: "தவறிய குப்பை சேகரிப்பு அல்லது நிரம்பிய தொட்டி குப்பை தேங்குவதற்குக் காரணமாக இருக்கலாம்.",
    },
    recommendedAction: {
      en: "Inspect the site, arrange collection, and check whether the bin capacity or pickup schedule needs adjustment.",
      ta: "இடத்தை ஆய்வு செய்து குப்பை சேகரிப்பை ஏற்பாடு செய்யவும்; தொட்டி அளவு அல்லது சேகரிப்பு அட்டவணையைச் சரிபார்க்கவும்.",
    },
  },
  water: {
    label: { en: "Water / leakage", ta: "தண்ணீர் / கசிவு" },
    terms: ["water", "leak", "pipe", "burst", "tap", "taps", "கசி", "குழாய", "தண்ணீர", "நீர", "குடிநீர"],
    possibleCause: {
      en: "A damaged pipe, joint, tap, or valve may be causing the leak or water problem.",
      ta: "சேதமடைந்த குழாய், இணைப்பு, குழாய் வாய் அல்லது வால்வு நீர் பிரச்சனையை ஏற்படுத்தியிருக்கலாம்.",
    },
    recommendedAction: {
      en: "Inspect the nearby water line and valves, isolate the leak if needed, and schedule a repair.",
      ta: "அருகிலுள்ள நீர் குழாய் மற்றும் வால்வுகளை ஆய்வு செய்து, தேவைப்பட்டால் கசிவைத் தனிமைப்படுத்தி பழுதுபார்க்கவும்.",
    },
  },
  road: {
    label: { en: "Road damage", ta: "சாலை சேதம்" },
    // "சேதம்" (generic damage) was removed: it said "road" for any damaged thing (e.g. a damaged pipe).
    terms: ["road", "pothole", "pavement", "crack", "asphalt", "சாலை", "பள்ளம்", "பள்ளத்", "குழி"],  // "பள்ள" alone would also match "பள்ளி" (school)
    possibleCause: {
      en: "Wear, water damage, or a weakened road base may have damaged the surface.",
      ta: "தேய்மானம், நீர் சேதம் அல்லது பலவீனமான அடித்தளம் சாலை மேற்பரப்பைச் சேதப்படுத்தியிருக்கலாம்.",
    },
    recommendedAction: {
      en: "Inspect the road and mark any immediate hazard; repair the surface and check drainage or the road base.",
      ta: "சாலையை ஆய்வு செய்து உடனடி ஆபத்து இருந்தால் குறியிடவும்; மேற்பரப்பைப் பழுதுபார்த்து வடிகால் அல்லது அடித்தளத்தைச் சரிபார்க்கவும்.",
    },
  },
  streetlight: {
    label: { en: "Streetlight", ta: "தெருவிளக்கு" },
    terms: [
      "streetlight", "street light", "street lamp", "lamp", "light", "bulb", "dark",
      "விளக்", "இருட்டு", "எரியவில்ல",
    ],
    possibleCause: {
      en: "The lamp, wiring, sensor, or power supply may have failed.",
      ta: "விளக்கு, மின்கம்பி, உணர்வி அல்லது மின்சார வழங்கல் செயலிழந்திருக்கலாம்.",
    },
    recommendedAction: {
      en: "Inspect the lamp and electrical supply; replace the failed part and make the area safe during repair.",
      ta: "விளக்கு மற்றும் மின்சார வழங்கலை ஆய்வு செய்யவும்; பழுதான பகுதியை மாற்றி பழுதுபார்க்கும் போது இடத்தைப் பாதுகாப்பாக வைத்திருக்கவும்.",
    },
  },
};

const PRIORITY_RULES = {
  high: [
    "urgent", "emergency", "danger", "hazard", "flood", "electric shock", "sparks", "injury",
    // "வெள்ள" alone would also match "வெள்ளை" (white), so the flood stems are spelled out.
    "அவசர", "ஆபத்", "வெள்ளம்", "வெள்ளத்", "மின்சார அதிர்ச்சி", "தீ விபத்து", "தீப்பிடி",
  ],
  medium: [
    "broken", "damage", "leak", "overflow", "pothole", "not working", "stagnant", "clogged", "blocked",
    "சேத", "உடைந்", "கசி", "நிரம்ப", "செயல்படவில்ல", "எரியவில்ல", "பழுது", "தேங்",
  ],
};

// English terms that must match a whole word (everything else is a word-start match).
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

function normalizeCategory(value) {
  const key = String(value || "").trim().toLowerCase();
  if (key === "light" || key === "street light" || key === "streetlight") return "streetlight";
  return Object.prototype.hasOwnProperty.call(CATEGORIES, key) ? key : "";
}

// Returns { key, basis } where basis says what decided the category.
function classifyDescription(text, selectedProblem) {
  const selected = normalizeCategory(selectedProblem);
  const scores = Object.entries(CATEGORIES).map(([key, category]) => ({
    key,
    score: category.terms.reduce((total, term) => total + (hasTerm(text, term) ? 1 : 0), 0),
  }));
  const best = Math.max(...scores.map((item) => item.score));

  if (best > 0) {
    const leaders = scores.filter((item) => item.score === best).map((item) => item.key);
    // On a tie, trust what the citizen selected instead of the object's key order.
    const key = selected && leaders.includes(selected) ? selected : leaders[0];
    return { key, basis: "description" };
  }
  return selected ? { key: selected, basis: "selectedType" } : { key: "", basis: "none" };
}

function analyzeComplaint(description, selectedProblem) {
  const text = normalizeText(description);
  const { key: categoryKey, basis } = classifyDescription(text, selectedProblem);
  const category = CATEGORIES[categoryKey];
  const priority = includesAny(text, PRIORITY_RULES.high)
    ? "High"
    : includesAny(text, PRIORITY_RULES.medium)
      ? "Medium"
      : "Low";

  return {
    category: categoryKey || "unknown",
    // "description" = matched keywords, "selectedType" = fell back to the citizen's choice, "none" = unknown
    basis,
    categoryLabel: category?.label || { en: "Unclear", ta: "தெளிவில்லை" },
    possibleCause: category?.possibleCause || {
      en: "The description does not identify a likely cause yet.",
      ta: "விவரத்தில் சாத்தியமான காரணம் இன்னும் தெளிவாகத் தெரியவில்லை.",
    },
    recommendedAction: category?.recommendedAction || {
      en: "Review the complaint details and inspect the reported location.",
      ta: "புகார் விவரங்களைப் பார்த்து குறிப்பிடப்பட்ட இடத்தை ஆய்வு செய்யவும்.",
    },
    priority,
    notice: {
      en: "Rule-based suggestion only. This is a possible cause, not a confirmed finding.",
      ta: "விதி அடிப்படையிலான பரிந்துரை மட்டுமே. இது சாத்தியமான காரணம்; உறுதிப்படுத்தப்பட்ட முடிவு அல்ல.",
    },
  };
}

module.exports = { analyzeComplaint, normalizeCategory };
