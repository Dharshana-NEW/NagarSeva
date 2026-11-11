const test = require("node:test");
const assert = require("node:assert/strict");
const { analyzeComplaint } = require("../lib/analysis");

test("classifies garbage overflow and gives a possible cause and action", () => {
  const result = analyzeComplaint("Garbage overflow near the bus stop", "");
  assert.equal(result.category, "garbage");
  assert.match(result.possibleCause.en, /collection|bin/i);
  assert.match(result.recommendedAction.en, /collection/i);
  assert.equal(result.priority, "Medium");
  assert.match(result.notice.en, /possible cause, not a confirmed/i);
});

test("classifies Tamil water leakage and detects high priority language", () => {
  const result = analyzeComplaint("குழாயில் கசிவு, அவசரமாக சரிசெய்யவும்", "");
  assert.equal(result.category, "water");
  assert.equal(result.priority, "High");
  assert.ok(result.possibleCause.ta.length > 0);
});

test("classifies damaged roads", () => {
  const result = analyzeComplaint("There is a damaged road with a pothole", "");
  assert.equal(result.category, "road");
  assert.equal(result.priority, "Medium");
});

test("classifies broken streetlights", () => {
  const result = analyzeComplaint("Broken streetlight is leaving the lane dark", "");
  assert.equal(result.category, "streetlight");
  assert.equal(result.priority, "Medium");
});

test("uses the selected type only when the description has no category clue", () => {
  const result = analyzeComplaint("Please look at this location", "light");
  assert.equal(result.category, "streetlight");
});

test("keeps an unknown complaint unclassified when no type was selected", () => {
  const result = analyzeComplaint("Please look at this location", "");
  assert.equal(result.category, "unknown");
  assert.equal(result.categoryLabel.en, "Unclear");
});

// ---- Added in the review: Tamil word endings and false positives ----

test("Tamil inflected words match: 'water is leaking on the road' is a Medium water complaint", () => {
  // This is the real complaint stored in complaints.json; it used to come out as priority Low.
  const result = analyzeComplaint("சாலையில் தண்ணீர் கசிகிறது.", "water");
  assert.equal(result.category, "water");
  assert.equal(result.priority, "Medium");
});

test("Tamil: dangerous flood is High, 'வெள்ளை' (white) is not a flood", () => {
  assert.equal(analyzeComplaint("வெள்ளத்தில் ஆபத்தான நிலை", "water").priority, "High");
  assert.equal(analyzeComplaint("வெள்ளை நிற குப்பை", "garbage").priority, "Low");
});

test("Tamil: streetlight not lit, pothole with locative ending", () => {
  const light = analyzeComplaint("தெருவில் விளக்கு எரியவில்லை", "");
  assert.equal(light.category, "streetlight");
  assert.equal(light.priority, "Medium");
  assert.equal(analyzeComplaint("பள்ளத்தில் தண்ணீர் தேங்குகிறது", "road").category, "road");
});

test("Tamil: 'பள்ளி' (school) is not a pothole", () => {
  assert.equal(analyzeComplaint("பள்ளி அருகே குப்பை", "").category, "garbage");
});

test("English terms match word starts only: flight/slight/broad do not trigger categories", () => {
  assert.equal(analyzeComplaint("The flight was slight", "").category, "unknown");
  assert.notEqual(analyzeComplaint("A broad avenue", "").category, "road");
  assert.equal(analyzeComplaint("Street lights are off", "").category, "streetlight");
  assert.notEqual(analyzeComplaint("They sell tape here", "").category, "water");
});

test("on a keyword tie the citizen's selected type wins", () => {
  // 'water' (water) and 'road' (road) both score 1; the selected type decides.
  assert.equal(analyzeComplaint("water on the road", "road").category, "road");
  assert.equal(analyzeComplaint("water on the road", "water").category, "water");
});

test("records what decided the category", () => {
  assert.equal(analyzeComplaint("garbage everywhere", "").basis, "description");
  assert.equal(analyzeComplaint("please look", "water").basis, "selectedType");
  assert.equal(analyzeComplaint("please look", "").basis, "none");
});
