// Voice-first complaint flow: a PURE state machine (no DOM, no fetch, Node-testable).
//
// Steps: language -> name -> mobile -> problem -> description -> location ->
//        photo(optional) -> summary/confirm -> submitted
//
// handle(state, event) -> { state, say, buttons, action }
//   state   - the new machine state
//   say     - a STRING KEY into chat-language STRINGS (the page renders it bilingually)
//   buttons - button set to show: "none" | "language" | "yesno" | "problems" | "keypad" | "photo" | "confirm" | "location" | "done"
//   action  - side effect the page must perform: "" | "listen" | "getLocation" | "submit" | "submitDone"
//
// The page drives the machine: speech / buttons produce events, and the page reads `action`
// to decide what to do (open the mic, fetch GPS, POST the complaint). The machine itself
// never touches the DOM or the network.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.NagarSevaChatFlow = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const chat =
    typeof require === "function" ? require("./chat-language") : window.NagarSevaChatLanguage;

  const STEPS = [
    "language", "name", "mobile", "problem", "description",
    "location", "photo", "summary", "submitted",
  ];
  const STEP_INDEX = Object.fromEntries(STEPS.map((step, i) => [step, i]));

  const NO_SPEECH_LIMIT = 2;

  // Start here. lang defaults to "" until the citizen picks; the page may pass a detected lang.
  function initialState() {
    return {
      step: "language",
      lang: "",
      data: { name: "", mobile: "", problem: "", description: "", lat: null, lng: null, address: "", photo: null },
      retries: 0,          // consecutive no-speech / unrecognised answers at the current step
      analysis: null,     // filled at the summary step by the page's /api/analyze call
    };
  }

  const BACK_COMMANDS = /^(go back|back|previous|பின்|பின்னால்|முந்தைய)$/i;
  const REPEAT_COMMANDS = /^(repeat|again|say again|மறுபடியும்|மீண்டும்)$/i;
  const START_OVER_COMMANDS = /^(start over|restart|cancel|மறுபடியும் தொடங்கு|ரத்து)$/i;
  const SKIP_COMMANDS = /^(skip|no photo|none|தவிர்|இல்லை|வேண்டாம்)$/i;

  function isMeta(text) {
    const value = String(text || "").trim().toLowerCase();
    return BACK_COMMANDS.test(value) || REPEAT_COMMANDS.test(value) || START_OVER_COMMANDS.test(value) || SKIP_COMMANDS.test(value);
  }

  // Produce the standard reply object for a step. The page appends the STRINGS[say] text.
  function reply(state, say, buttons, action) {
    return { state, say, buttons, action: action || "" };
  }

  // Re-ask the current question; after NO_SPEECH_LIMIT retries, switch to buttons/keypad.
  function retryOrFallback(state, sayKey, fallbackButtons) {
    state.retries += 1;
    const useFallback = state.retries >= NO_SPEECH_LIMIT;
    return reply(state, sayKey, useFallback ? fallbackButtons : "none", "listen");
  }

  function goBack(state) {
    const index = STEP_INDEX[state.step];
    if (index <= 0) return reply({ ...state, retries: 0 }, "chooseLanguage", "language", "listen");
    const prev = STEPS[index - 1];
    // photo is optional; back from summary goes to photo, back from photo goes to location.
    const next = { ...state, step: prev, retries: 0 };
    const prompt = stepPrompt(next);
    return reply(next, prompt.say, prompt.buttons, "listen");
  }

  function stepPrompt(state) {
    switch (state.step) {
      case "language": return { say: "chooseLanguage", buttons: "language" };
      case "name": return { say: "askName", buttons: "none" };
      case "mobile": return { say: "askMobile", buttons: state.retries >= NO_SPEECH_LIMIT ? "keypad" : "none" };
      case "problem": return { say: "askProblem", buttons: state.retries >= NO_SPEECH_LIMIT ? "problems" : "none" };
      case "description": return { say: "askDescription", buttons: "none" };
      case "location": return { say: "askLocation", buttons: "location", action: "getLocation" };
      case "photo": return { say: "askPhoto", buttons: "photo" };
      case "summary": return { say: "confirmSummary", buttons: "confirm" };
      case "submitted": return { say: "submitted", buttons: "done" };
      default: return { say: "unsure", buttons: "none" };
    }
  }

  function advance(state) {
    const index = STEP_INDEX[state.step];
    const nextStep = STEPS[index + 1] || "submitted";
    const next = { ...state, step: nextStep, retries: 0 };
    const prompt = stepPrompt(next);
    return reply(next, prompt.say, prompt.buttons, prompt.action || "listen");
  }

  // ---------------------------------------------------------------- per-step handlers
  function handleLanguage(state, text) {
    const picked = chat.parseLanguageChoice(text);
    if (picked) {
      const next = { ...state, lang: picked, retries: 0 };
      return advance(next);
    }
    // If they spoke Tamil, treat it as choosing Tamil; English text -> English.
    if (chat.detectLanguage(text) === "ta") {
      const next = { ...state, lang: "ta", retries: 0 };
      return advance(next);
    }
    return retryOrFallback({ ...state }, "chooseLanguage", "language");
  }

  function handleName(state, text) {
    const value = String(text || "").trim();
    if (value && !isMeta(value)) {
      return advance({ ...state, data: { ...state.data, name: value.slice(0, 100) }, retries: 0 });
    }
    return retryOrFallback({ ...state }, "askName", "none");
  }

  function handleMobile(state, text) {
    const digits = chat.parseMobileNumber(text);
    if (digits) return advance({ ...state, data: { ...state.data, mobile: digits }, retries: 0 });
    return retryOrFallback({ ...state }, "invalidMobile", "keypad");
  }

  function handleProblem(state, text) {
    const match = chat.parseProblem(text);
    if (match) {
      return advance({ ...state, data: { ...state.data, problem: match }, retries: 0 });
    }
    // No match or unsure (null means no match or tie): after retries, show the 4 icon buttons.
    const value = String(text || "").trim();
    const hasAnyInput = value.length > 0;
    return retryOrFallback({ ...state }, hasAnyInput ? "problemUnsure" : "retryProblem", "problems");
  }

  function handleDescription(state, text) {
    const value = String(text || "").trim();
    if (value.length >= 3) {
      return advance({ ...state, data: { ...state.data, description: value.slice(0, 3000) }, retries: 0 });
    }
    return retryOrFallback({ ...state }, "retryProblem", "none");
  }

  function handlePhoto(state, text) {
    if (SKIP_COMMANDS.test(String(text || "").trim().toLowerCase())) {
      return advance({ ...state, retries: 0 });
    }
    // The page handles the actual file capture via the "photo" buttons; a spoken "yes" is not
    // enough on its own, so we re-ask unless they skip.
    return reply({ ...state, retries: state.retries + 1 }, "askPhoto", "photo", "listen");
  }

  function handleSummary(state, text) {
    const yn = chat.parseYesNo(text);
    if (yn === "yes") {
      const next = { ...state, retries: 0 };
      return reply(next, "submitting", "none", "submit");
    }
    if (yn === "no") {
      // Start the whole complaint over but keep the language + identity.
      const reset = initialState();
      reset.lang = state.lang;
      reset.data.name = state.data.name;
      reset.data.mobile = state.data.mobile;
      return reply({ ...reset, step: "problem", retries: 0 }, "askProblem", "none", "listen");
    }
    return retryOrFallback({ ...state }, "confirmSummary", "confirm");
  }

  // ---------------------------------------------------------------- main entry point
  // event: { type: "text" | "no-speech" | "button", value, extra }
  //   "text"      - the citizen spoke or typed something
  //   "no-speech" - the mic heard nothing (counts as a retry)
  //   "button"    - a UI button was pressed; value is the button id ("lang:en", "problem:water", "mobile:98765...", "yes", "no", "skip", "back", "repeat", "startover", "location:ok", "photo:skip", "submit:done")
  //   extra       - optional payload, e.g. { lat, lng, address } for location, { analysis } at summary, { code } at submit done
  function handle(inputState, event) {
    const state = inputState || initialState();
    const { type, value, extra } = event || {};

    // ----- global commands (only when there is text)
    if (type === "text") {
      const lower = String(value || "").trim().toLowerCase();
      if (START_OVER_COMMANDS.test(lower)) {
        const reset = initialState();
        reset.lang = state.lang;
        const prompt = stepPrompt(reset);
        return reply(reset, prompt.say, prompt.buttons, prompt.action || "listen");
      }
      if (BACK_COMMANDS.test(lower)) return goBack(state);
      if (REPEAT_COMMANDS.test(lower)) {
        const prompt = stepPrompt(state);
        return reply({ ...state, retries: 0 }, prompt.say, prompt.buttons, prompt.action || "listen");
      }
    }

    // ----- button events map onto step-specific values
    if (type === "button") {
      return handleButton(state, value, extra);
    }

    // ----- no-speech: counts as a retry, and after the limit we surface buttons/keypad
    if (type === "no-speech") {
      const bumped = { ...state, retries: state.retries + 1 };
      const prompt = stepPrompt(bumped);
      const nonTrivial = prompt.buttons && prompt.buttons !== "none";
      return reply(bumped, prompt.say, nonTrivial ? prompt.buttons : "none", "listen");
    }

    // ----- text routed to the current step
    switch (state.step) {
      case "language": return handleLanguage(state, value);
      case "name": return handleName(state, value);
      case "mobile": return handleMobile(state, value);
      case "problem": return handleProblem(state, value);
      case "description": return handleDescription(state, value);
      case "photo": return handlePhoto(state, value);
      case "summary": return handleSummary(state, value);
      default: return reply(state, "unsure", "none", "listen");
    }
  }

  function handleButton(state, value, extra) {
    const v = String(value || "");
    const e = extra || {};
    const prompt = (s) => { const p = stepPrompt(s); return reply(s, p.say, p.buttons, p.action || "listen"); };

    if (v === "back") return goBack(state);
    if (v === "repeat") { return prompt({ ...state, retries: 0 }); }
    if (v === "startover") {
      const reset = initialState();
      reset.lang = state.lang;
      return prompt(reset);
    }

    if (v.startsWith("lang:")) {
      const lang = v.slice(5) === "ta" ? "ta" : "en";
      return advance({ ...state, lang, retries: 0 });
    }

    if (state.step === "mobile" && v.startsWith("mobile:")) {
      const digits = v.slice(7).replace(/\D/g, "");
      if (/^[6-9]\d{9}$/.test(digits)) return advance({ ...state, data: { ...state.data, mobile: digits }, retries: 0 });
      return retryOrFallback({ ...state }, "invalidMobile", "keypad");
    }

    if (state.step === "problem" && v.startsWith("problem:")) {
      const problem = v.slice(8);
      const valid = ["garbage", "water", "road", "streetlight", "light"].includes(problem);
      if (valid) {
        // Normalise the legacy "light" label to "streetlight" used by the analyzer terms.
        const normalized = problem === "light" ? "streetlight" : problem;
        return advance({ ...state, data: { ...state.data, problem: normalized }, retries: 0 });
      }
      return retryOrFallback({ ...state }, "retryProblem", "problems");
    }

    if (state.step === "photo" && (v === "skip" || v === "photo:skip")) {
      return advance({ ...state, retries: 0 });
    }
    if (state.step === "photo" && v === "photo:taken") {
      return advance({ ...state, data: { ...state.data, photo: "yes" }, retries: 0 });
    }

    if (state.step === "location" && v === "location:ok") {
      const data = { ...state.data, lat: e.lat ?? state.data.lat, lng: e.lng ?? state.data.lng, address: e.address ?? state.data.address };
      return advance({ ...state, data, retries: 0 });
    }

    if (state.step === "summary") {
      if (v === "yes") return reply({ ...state, retries: 0 }, "submitting", "none", "submit");
      if (v === "no") {
        const reset = initialState();
        reset.lang = state.lang;
        reset.data.name = state.data.name;
        reset.data.mobile = state.data.mobile;
        return reply({ ...reset, step: "problem", retries: 0 }, "askProblem", "none", "listen");
      }
    }

    // A "submit:done" button arrives after the page has POSTed the complaint.
    if (v === "submit:done") {
      const next = { ...state, step: "submitted", retries: 0, data: { ...state.data } };
      if (e.code) next.data.code = e.code;
      return reply(next, "submitted", "done", "submitDone");
    }

    // Fallback: re-prompt the current step.
    return prompt(state);
  }

  return { initialState, handle, STEPS };
});
