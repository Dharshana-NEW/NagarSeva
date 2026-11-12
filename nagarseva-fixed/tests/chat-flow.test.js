const test = require("node:test");
const assert = require("node:assert/strict");
const flow = require("../public/chat-flow");

function walk(events, state) {
  let current = state || flow.initialState();
  let last;
  for (const event of events) {
    last = flow.handle(current, event);
    current = last.state;
  }
  return last;
}

test("initial state is at the language step with empty data", () => {
  const s = flow.initialState();
  assert.equal(s.step, "language");
  assert.equal(s.lang, "");
  assert.equal(s.data.mobile, "");
});

// ---------------------------------------------------------------- happy path (English)
test("full happy path in English reaches the summary and submits", () => {
  let s = flow.initialState();
  let r;

  r = flow.handle(s, { type: "button", value: "lang:en" });
  assert.equal(r.state.step, "name");
  assert.equal(r.state.lang, "en");

  s = r.state;
  r = flow.handle(s, { type: "text", value: "Ravi" });
  assert.equal(r.state.step, "mobile");

  s = r.state;
  r = flow.handle(s, { type: "text", value: "9876543210" });
  assert.equal(r.state.step, "problem");
  assert.equal(r.state.data.mobile, "9876543210");

  s = r.state;
  r = flow.handle(s, { type: "text", value: "Water is leaking from the pipe" });
  assert.equal(r.state.step, "description");
  assert.equal(r.state.data.problem, "water");

  s = r.state;
  r = flow.handle(s, { type: "text", value: "There is a big leak near the bus stop" });
  assert.equal(r.state.step, "location");

  s = r.state;
  r = flow.handle(s, { type: "button", value: "location:ok", extra: { lat: 13.08, lng: 80.27, address: "Chennai" } });
  assert.equal(r.state.step, "photo");
  assert.equal(r.state.data.address, "Chennai");

  s = r.state;
  r = flow.handle(s, { type: "button", value: "skip" });
  assert.equal(r.state.step, "summary");

  s = r.state;
  r = flow.handle(s, { type: "button", value: "yes" });
  assert.equal(r.action, "submit");

  s = r.state;
  r = flow.handle(s, { type: "button", value: "submit:done", extra: { code: "22B887D1" } });
  assert.equal(r.state.step, "submitted");
  assert.equal(r.state.data.code, "22B887D1");
  assert.equal(r.action, "submitDone");
});

// ---------------------------------------------------------------- happy path (Tamil)
test("full happy path in Tamil: spoken Tamil sets the language and matches problem stems", () => {
  let s = flow.initialState();
  let r;

  // Speaking Tamil at the language step selects Tamil.
  r = flow.handle(s, { type: "text", value: "தமிழ்" });
  assert.equal(r.state.step, "name");
  assert.equal(r.state.lang, "ta");

  s = r.state;
  r = flow.handle(s, { type: "text", value: "குமார்" });
  assert.equal(r.state.step, "mobile");

  s = r.state;
  r = flow.handle(s, { type: "text", value: "98765 43210" });
  assert.equal(r.state.step, "problem");
  assert.equal(r.state.data.mobile, "9876543210");

  s = r.state;
  // Inflected Tamil: "சாலையில் தண்ணீர் கசிகிறது" -> water
  r = flow.handle(s, { type: "text", value: "சாலையில் தண்ணீர் கசிகிறது" });
  assert.equal(r.state.step, "description");
  assert.equal(r.state.data.problem, "water");

  s = r.state;
  r = flow.handle(s, { type: "text", value: "குழாயில் இருந்து தண்ணீர் வருகிறது" });
  assert.equal(r.state.step, "location");

  s = r.state;
  r = flow.handle(s, { type: "button", value: "location:ok", extra: { lat: 11.0, lng: 77.0, address: "கோயம்புத்தூர்" } });
  assert.equal(r.state.step, "photo");

  s = r.state;
  r = flow.handle(s, { type: "text", value: "இல்லை" });
  assert.equal(r.state.step, "summary");

  s = r.state;
  r = flow.handle(s, { type: "text", value: "ஆம்" });
  assert.equal(r.action, "submit");

  s = r.state;
  r = flow.handle(s, { type: "button", value: "submit:done", extra: { code: "A1B2C3D4" } });
  assert.equal(r.state.step, "submitted");
});

// ---------------------------------------------------------------- go back
test("'go back' from the mobile step returns to name and keeps the language", () => {
  let s = flow.initialState();
  s = flow.handle(s, { type: "button", value: "lang:en" }).state;
  s = flow.handle(s, { type: "text", value: "Ravi" }).state;
  assert.equal(s.step, "mobile");

  const r = flow.handle(s, { type: "text", value: "go back" });
  assert.equal(r.state.step, "name");
  assert.equal(r.state.lang, "en");
});

test("'back' from the summary step goes to photo (optional step)", () => {
  let s = flow.initialState();
  s = flow.handle(s, { type: "button", value: "lang:en" }).state;
  s = flow.handle(s, { type: "text", value: "Ravi" }).state;
  s = flow.handle(s, { type: "text", value: "9876543210" }).state;
  s = flow.handle(s, { type: "text", value: "Water is leaking" }).state;
  s = flow.handle(s, { type: "text", value: "big leak near bus stop" }).state;
  s = flow.handle(s, { type: "button", value: "location:ok", extra: { lat: 13, lng: 80, address: "x" } }).state;
  s = flow.handle(s, { type: "button", value: "skip" }).state;
  assert.equal(s.step, "summary");

  const r = flow.handle(s, { type: "text", value: "back" });
  assert.equal(r.state.step, "photo");
});

// ---------------------------------------------------------------- start over
test("'start over' resets the complaint but keeps language and identity", () => {
  let s = flow.initialState();
  s = flow.handle(s, { type: "button", value: "lang:ta" }).state;
  s = flow.handle(s, { type: "text", value: "குமார்" }).state;
  s = flow.handle(s, { type: "text", value: "9876543210" }).state;
  s = flow.handle(s, { type: "text", value: "சாலையில் தண்ணீர் கசிகிறது" }).state;

  const r = flow.handle(s, { type: "text", value: "start over" });
  assert.equal(r.state.step, "language");
  assert.equal(r.state.lang, "ta");
  assert.equal(r.state.data.name, "");
  assert.equal(r.state.data.mobile, "");
});

// ---------------------------------------------------------------- no-speech fallback
test("after 2 no-speech failures the mobile step shows the keypad buttons", () => {
  let s = flow.initialState();
  s = flow.handle(s, { type: "button", value: "lang:en" }).state;
  s = flow.handle(s, { type: "text", value: "Ravi" }).state;

  let r = flow.handle(s, { type: "no-speech" });
  assert.equal(r.buttons, "none", "first no-speech still asks for speech");
  s = r.state;
  r = flow.handle(s, { type: "no-speech" });
  assert.equal(r.buttons, "keypad", "second no-speech falls back to the on-screen keypad");
});

test("after 2 no-speech failures the problem step shows the 4 icon buttons", () => {
  let s = flow.initialState();
  s = flow.handle(s, { type: "button", value: "lang:en" }).state;
  s = flow.handle(s, { type: "text", value: "Ravi" }).state;
  s = flow.handle(s, { type: "text", value: "9876543210" }).state;

  let r = flow.handle(s, { type: "no-speech" });
  s = r.state;
  r = flow.handle(s, { type: "no-speech" });
  assert.equal(r.buttons, "problems", "problem step falls back to icon buttons");
});

// ---------------------------------------------------------------- unsure problem
test("an unsure problem (two categories tie) does not guess, then buttons let the citizen pick", () => {
  let s = flow.initialState();
  s = flow.handle(s, { type: "button", value: "lang:en" }).state;
  s = flow.handle(s, { type: "text", value: "Ravi" }).state;
  s = flow.handle(s, { type: "text", value: "9876543210" }).state;

  // "road water" ties road and water -> unsure
  const r1 = flow.handle(s, { type: "text", value: "road and water problem" });
  assert.equal(r1.state.step, "problem", "stays on the problem step");
  assert.equal(r1.say, "problemUnsure");

  // Citizen taps the water icon.
  const r2 = flow.handle(r1.state, { type: "button", value: "problem:water" });
  assert.equal(r2.state.step, "description");
  assert.equal(r2.state.data.problem, "water");
});

// ---------------------------------------------------------------- invalid mobile
test("an invalid mobile number re-asks and does not advance", () => {
  let s = flow.initialState();
  s = flow.handle(s, { type: "button", value: "lang:en" }).state;
  s = flow.handle(s, { type: "text", value: "Ravi" }).state;

  const r = flow.handle(s, { type: "text", value: "12345" });
  assert.equal(r.state.step, "mobile", "still on mobile");
  assert.equal(r.say, "invalidMobile");

  // A valid one right after still works.
  const r2 = flow.handle(r.state, { type: "text", value: "9876543210" });
  assert.equal(r2.state.step, "problem");
});

// ---------------------------------------------------------------- repeat
test("'repeat' re-asks the current question without changing state", () => {
  let s = flow.initialState();
  s = flow.handle(s, { type: "button", value: "lang:en" }).state;
  s = flow.handle(s, { type: "text", value: "Ravi" }).state;
  const stepBefore = s.step;

  const r = flow.handle(s, { type: "text", value: "repeat" });
  assert.equal(r.state.step, stepBefore);
  assert.equal(r.say, "askMobile");
});

// ---------------------------------------------------------------- photo skip + keypad submit
test("keypad-entered mobile number is accepted via button event", () => {
  let s = flow.initialState();
  s = flow.handle(s, { type: "button", value: "lang:en" }).state;
  s = flow.handle(s, { type: "text", value: "Ravi" }).state;

  const r = flow.handle(s, { type: "button", value: "mobile:9123456780" });
  assert.equal(r.state.step, "problem");
  assert.equal(r.state.data.mobile, "9123456780");
});
