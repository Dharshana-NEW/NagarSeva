// Voice-first chat page. Drives the chat-flow state machine with speech recognition,
// speech synthesis, and on-screen buttons. Works fully with buttons only when speech
// is unavailable. Reuses the reverse-geocoding pattern from app.js (no duplication of
// the server-side analysis/complaint endpoints — those are called as-is).
(function () {
  const API = window.location.pathname.startsWith("/nagar-seva") ? "/nagar-seva" : "";
  const flow = window.NagarSevaChatFlow;
  const chat = window.NagarSevaChatLanguage;

  const PROBLEM_ICONS = {
    garbage: { icon: "🗑️", en: "Garbage", ta: "குப்பை" },
    water:   { icon: "💧", en: "Water",   ta: "தண்ணீர்" },
    road:    { icon: "🛣️", en: "Road",    ta: "சாலை" },
    streetlight: { icon: "💡", en: "Streetlight", ta: "தெருவிளக்கு" },
  };

  let state = flow.initialState();
  let recognition = null;
  let listening = false;
  let keypadBuffer = "";
  let voices = [];
  let taVoiceWarned = false;

  // -------------------------------------------------------------- DOM helpers
  const chatLog = document.getElementById("chatLog");
  const micButton = document.getElementById("micButton");
  const micStatus = document.getElementById("micStatus");
  const controlArea = document.getElementById("controlArea");
  const photoInput = document.getElementById("photoInput");
  const autoListenBox = document.getElementById("autoListen");

  // Always start unticked: the mic may only listen on tap unless the citizen opts in.
  if (autoListenBox) autoListenBox.checked = false;

  function loadVoices() {
    if (window.speechSynthesis) voices = window.speechSynthesis.getVoices() || [];
  }
  if (window.speechSynthesis) {
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
  }

  function lang() { return state.lang || "ta"; }
  function t(key) { return chat.STRINGS[lang()]?.[key] || chat.STRINGS.en[key] || key; }

  function addBubble(text, role) {
    const bubble = document.createElement("div");
    bubble.className = `chat-bubble ${role}`;
    bubble.textContent = text;
    chatLog.append(bubble);
    chatLog.scrollTop = chatLog.scrollHeight;
    return bubble;
  }

  // -------------------------------------------------------------- speech synthesis
  function voiceFor(langCode) {
    return voices.find((v) => v.lang && v.lang.toLowerCase().startsWith(langCode)) || null;
  }

  function speak(text) {
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const taMode = lang() === "ta";
    utterance.lang = taMode ? "ta-IN" : "en-IN";
    utterance.rate = 0.95;
    const picked = voiceFor(taMode ? "ta" : "en");
    if (picked) utterance.voice = picked;
    else if (taMode && voices.length && !taVoiceWarned) {
      // Voices have loaded and none of them speaks Tamil.
      taVoiceWarned = true;
      addBubble(taMode
        ? "இந்தச் சாதனத்தில் தமிழ் குரல் நிறுவப்படவில்லை. எனவே நான் தமிழை வாசிக்க முடியாது."
        : "No Tamil voice is installed on this device, so I cannot read Tamil aloud.", "system");
    }
    window.speechSynthesis.speak(utterance);
  }

  // -------------------------------------------------------------- speech recognition
  function speechConstructor() {
    return window.SpeechRecognition || window.webkitSpeechRecognition || null;
  }

  function startListening() {
    if (listening) return;
    const SpeechRecognition = speechConstructor();
    if (!SpeechRecognition) {
      micStatus.textContent = t("speechUnsupported") || "Speech unavailable — use buttons.";
      return;
    }
    try {
      recognition = new SpeechRecognition();
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.lang = lang() === "ta" ? "ta-IN" : "en-IN";
      recognition.onstart = () => {
        listening = true;
        micButton.classList.add("listening");
        micStatus.classList.add("listening");
        micStatus.textContent = lang() === "ta" ? "கேட்கிறது…" : "Listening…";
      };
      recognition.onresult = (event) => {
        const alt = event.results?.[0]?.[0];
        const transcript = alt?.transcript || "";
        const confidence = typeof alt?.confidence === "number" ? alt.confidence : 1;
        if (transcript && confidence >= 0.4) {
          addBubble(transcript, "user");
          processEvent({ type: "text", value: transcript });
        } else if (transcript) {
          addBubble(lang() === "ta"
            ? "தெளிவாகக் கேட்கவில்லை. மைக்கை அழுத்தி மீண்டும் பேசுங்கள்."
            : "I did not catch that clearly. Tap the mic and speak again.", "system");
        }
      };
      recognition.onerror = (event) => {
        if (event.error === "no-speech" || event.error === "aborted") {
          processEvent({ type: "no-speech" });
        } else {
          micStatus.textContent = t("micUnavailable") || "Microphone unavailable.";
        }
      };
      recognition.onend = () => {
        listening = false;
        micButton.classList.remove("listening");
        micStatus.classList.remove("listening");
        micStatus.textContent = "";
      };
      recognition.start();
    } catch {
      micStatus.textContent = t("micUnavailable") || "Microphone unavailable.";
    }
  }

  function stopListening() {
    if (recognition && listening) {
      try { recognition.stop(); } catch { /* already stopped */ }
    }
  }

  // -------------------------------------------------------------- the main loop
  function processEvent(event) {
    const result = flow.handle(state, event);
    state = result.state;
    render(result);
  }

  function render(result) {
    // Speak the assistant question and show it as a bubble.
    const question = t(result.say);
    if (result.say !== "submitting") {
      addBubble(question, "assistant");
      speak(question);
    }

    // Perform any side-effect action the machine requested.
    if (result.action === "getLocation") getLocation();
    if (result.action === "submit") submitComplaint();

    renderControls(result.buttons);

    // Auto-listen only when the citizen ticked the checkbox; otherwise the mic
    // listens strictly on tap.
    if (result.action === "listen" && autoListenBox?.checked && !listening && state.step !== "submitted") {
      setTimeout(() => {
        if (autoListenBox?.checked && !listening) startListening();
      }, 900);
    }
  }

  // -------------------------------------------------------------- controls per step
  function renderControls(buttons) {
    controlArea.replaceChildren();
    keypadBuffer = "";

    // Meta buttons are always available once a language is chosen.
    if (state.step !== "language" && state.step !== "submitted") {
      const meta = document.createElement("div");
      meta.className = "meta-buttons";
      const back = makeMetaButton(lang() === "ta" ? "← பின்னால்" : "← Back", "back");
      const repeat = makeMetaButton(lang() === "ta" ? "மறுபடியும்" : "Repeat", "repeat");
      const over = makeMetaButton(lang() === "ta" ? "மறுபடியும் தொடங்கு" : "Start over", "startover");
      meta.append(back, repeat, over);
      controlArea.append(meta);
    }

    switch (buttons) {
      case "language": renderLanguageButtons(); break;
      case "yesno": renderYesNo(); break;
      case "problems": renderProblemButtons(); break;
      case "keypad": renderKeypad(); break;
      case "photo": renderPhotoButtons(); break;
      case "confirm": renderConfirmButtons(); break;
      case "location": renderLocationConfirm(); break;
      case "done": renderDone(); break;
      // "none" -> mic only
    }
  }

  function makeMetaButton(label, value) {
    const btn = document.createElement("button");
    btn.className = "meta-btn";
    btn.textContent = label;
    btn.addEventListener("click", () => { stopListening(); processEvent({ type: "button", value }); });
    return btn;
  }

  function renderLanguageButtons() {
    const wrap = document.createElement("div");
    wrap.className = "lang-buttons";
    const en = document.createElement("button");
    en.className = "lang-btn";
    en.textContent = "1 · English";
    en.addEventListener("click", () => processEvent({ type: "button", value: "lang:en" }));
    const ta = document.createElement("button");
    ta.className = "lang-btn";
    ta.textContent = "2 · தமிழ்";
    ta.addEventListener("click", () => processEvent({ type: "button", value: "lang:ta" }));
    wrap.append(en, ta);
    controlArea.append(wrap);
  }

  function renderYesNo() {
    const wrap = document.createElement("div");
    wrap.className = "yesno-buttons";
    const yes = document.createElement("button");
    yes.className = "yesno-btn yes";
    yes.textContent = lang() === "ta" ? "ஆம்" : "Yes";
    yes.addEventListener("click", () => processEvent({ type: "button", value: "yes" }));
    const no = document.createElement("button");
    no.className = "yesno-btn no";
    no.textContent = lang() === "ta" ? "இல்லை" : "No";
    no.addEventListener("click", () => processEvent({ type: "button", value: "no" }));
    wrap.append(yes, no);
    controlArea.append(wrap);
  }

  function renderProblemButtons() {
    const wrap = document.createElement("div");
    wrap.className = "problem-buttons";
    for (const [key, info] of Object.entries(PROBLEM_ICONS)) {
      const btn = document.createElement("button");
      btn.className = "problem-icon-btn";
      btn.innerHTML = `<span class="pi-icon">${info.icon}</span><span class="pi-label">${info.en}</span><br><span class="pi-ta">${info.ta}</span>`;
      btn.addEventListener("click", () => processEvent({ type: "button", value: `problem:${key}` }));
      wrap.append(btn);
    }
    controlArea.append(wrap);
  }

  function renderKeypad() {
    const display = document.createElement("div");
    display.className = "keypad-display";
    display.textContent = keypadBuffer || "—";
    display.id = "keypadDisplay";

    const pad = document.createElement("div");
    pad.className = "keypad";

    const keys = ["1","2","3","4","5","6","7","8","9","0","⌫","✓"];
    for (const key of keys) {
      const btn = document.createElement("button");
      btn.className = "keypad-btn";
      btn.textContent = key;
      if (key === "⌫") {
        btn.addEventListener("click", () => {
          keypadBuffer = keypadBuffer.slice(0, -1);
          document.getElementById("keypadDisplay").textContent = keypadBuffer || "—";
        });
      } else if (key === "✓") {
        btn.style.color = "var(--green)";
        btn.addEventListener("click", () => {
          if (keypadBuffer.length === 10) {
            processEvent({ type: "button", value: `mobile:${keypadBuffer}` });
          }
        });
      } else {
        btn.addEventListener("click", () => {
          if (keypadBuffer.length < 10) {
            keypadBuffer += key;
            document.getElementById("keypadDisplay").textContent = keypadBuffer;
          }
        });
      }
      pad.append(btn);
    }
    controlArea.append(display, pad);
  }

  function renderPhotoButtons() {
    const wrap = document.createElement("div");
    wrap.className = "photo-buttons";
    const take = document.createElement("button");
    take.className = "photo-btn take";
    take.textContent = lang() === "ta" ? "📷 படம் எடு" : "📷 Take photo";
    take.addEventListener("click", () => photoInput.click());
    const skip = document.createElement("button");
    skip.className = "photo-btn skip";
    skip.textContent = lang() === "ta" ? "தவிர்" : "Skip";
    skip.addEventListener("click", () => processEvent({ type: "button", value: "skip" }));
    wrap.append(take, skip);
    controlArea.append(wrap);
  }

  function renderConfirmButtons() {
    // Show the summary text before the yes/no.
    const summary = buildSummaryText();
    if (summary) addBubble(summary, "assistant");

    const wrap = document.createElement("div");
    wrap.className = "yesno-buttons";
    const yes = document.createElement("button");
    yes.className = "yesno-btn yes";
    yes.textContent = lang() === "ta" ? "ஆம் — சமர்ப்பி" : "Yes — Submit";
    yes.addEventListener("click", () => processEvent({ type: "button", value: "yes" }));
    const no = document.createElement("button");
    no.className = "yesno-btn no";
    no.textContent = lang() === "ta" ? "இல்லை" : "No";
    no.addEventListener("click", () => processEvent({ type: "button", value: "no" }));
    wrap.append(yes, no);
    controlArea.append(wrap);
  }

  function buildSummaryText() {
    const d = state.data;
    const L = lang();
    const problemInfo = PROBLEM_ICONS[d.problem] || PROBLEM_ICONS[d.problem === "light" ? "streetlight" : ""];
    const problemLabel = problemInfo ? (L === "ta" ? problemInfo.ta : problemInfo.en) : d.problem;
    const priority = state.analysis?.priority || "";
    const priorityLabel = priority ? (L === "ta" ? priorityTa(priority) : priority) : "";
    const parts = [
      `${L === "ta" ? "பிரச்சனை" : "Problem"}: ${problemLabel}`,
      `${L === "ta" ? "இடம்" : "Place"}: ${d.address || `${d.lat ?? ""}, ${d.lng ?? ""}`}`,
    ];
    if (priorityLabel) parts.push(`${L === "ta" ? "முன்னுரிமை" : "Priority"}: ${priorityLabel}`);
    return parts.join("\n");
  }

  function priorityTa(p) {
    return { High: "அதிகம்", Medium: "நடுத்தரம்", Low: "குறைவு" }[p] || p;
  }

  function renderLocationConfirm() {
    // getLocation() populates state.data.lat/lng/address; we just show a confirm box.
    const box = document.createElement("div");
    box.className = "location-box";
    box.textContent = state.data.address || `${state.data.lat ?? ""}, ${state.data.lng ?? ""}`;
    const wrap = document.createElement("div");
    wrap.className = "yesno-buttons";
    const yes = document.createElement("button");
    yes.className = "yesno-btn yes";
    yes.textContent = lang() === "ta" ? "ஆம்" : "Yes";
    yes.addEventListener("click", () => processEvent({
      type: "button", value: "location:ok",
      extra: { lat: state.data.lat, lng: state.data.lng, address: state.data.address },
    }));
    const no = document.createElement("button");
    no.className = "yesno-btn no";
    no.textContent = lang() === "ta" ? "இல்லை — மறுபடியும்" : "No — retry";
    no.addEventListener("click", () => getLocation());
    wrap.append(yes, no);
    controlArea.append(box, wrap);
  }

  function renderDone() {
    const code = state.data.code || "";
    if (code) {
      const codeBox = document.createElement("div");
      codeBox.className = "reference-code";
      codeBox.textContent = code;
      controlArea.append(codeBox);
      // Speak the reference code one character at a time for clarity.
      const spelled = code.split("").join(" ");
      speak(`${t("submitted")} ${spelled}`);
    }
    const link = document.createElement("a");
    link.className = "btn btn-primary done-link";
    link.href = "/";
    link.textContent = lang() === "ta" ? "முகப்புக்குச் செல்" : "Go to home";
    controlArea.append(link);
  }

  // -------------------------------------------------------------- location (reuses app.js reverse-geocoding pattern)
  function getLocation() {
    if (!navigator.geolocation) {
      addBubble(lang() === "ta" ? "இடத்தைப் பெற முடியவில்லை. தயவுசெய்து வரைபடத்தில் தேர்ந்தெடுக்கவும்." : "Could not get your location.", "system");
      return;
    }
    micStatus.textContent = lang() === "ta" ? "இடம் கண்டறியப்படுகிறது…" : "Getting location…";
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        state.data.lat = latitude;
        state.data.lng = longitude;
        state.data.address = "";
        try {
          const url = new URL("https://nominatim.openstreetmap.org/reverse");
          url.search = new URLSearchParams({ format: "json", lat: String(latitude), lon: String(longitude) });
          const response = await fetch(url);
          if (response.ok) {
            const result = await response.json();
            state.data.address = result.display_name || "";
          }
        } catch {
          state.data.address = "";
        }
        micStatus.textContent = "";
        // Refresh the location confirm box with the resolved address.
        renderControls("location");
        addBubble(state.data.address || `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`, "system");
      },
      () => {
        micStatus.textContent = "";
        addBubble(lang() === "ta" ? "இடத்தைப் பெற முடியவில்லை." : "Could not get your location.", "system");
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }

  // -------------------------------------------------------------- summary: analyze then confirm
  // The flow asks "Shall I submit?" — before that, the page fetches /api/analyze so the
  // summary can read out the type and suggested priority. This is the same endpoint app.js uses.
  async function fetchAnalysis() {
    const d = state.data;
    if (!d.description) return;
    try {
      const response = await fetch(`${API}/api/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description: d.description, problem: d.problem }),
      });
      if (response.ok) {
        const result = await response.json();
        state.analysis = result.analysis;
      }
    } catch {
      // Non-fatal: the summary just omits the priority.
    }
  }

  // Intercept the transition into the summary step to fetch the analysis first.
  // We wrap processEvent: when the machine reaches "summary", fetch analysis then render.
  const originalProcessEvent = processEvent;
  function processEventWithSummary(event) {
    const result = flow.handle(state, event);
    state = result.state;
    if (state.step === "summary" && !state.analysis) {
      fetchAnalysis().then(() => render(result));
      return;
    }
    render(result);
  }
  // Replace the bound version used by all button/speech handlers.
  processEvent = processEventWithSummary;

  // -------------------------------------------------------------- submit (same endpoint as app.js)
  async function submitComplaint() {
    const d = state.data;
    addBubble(t("submitting"), "system");

    const formData = new FormData();
    formData.append("name", d.name || "");
    formData.append("mobile", d.mobile || "");
    // The server expects "light" for streetlight in its PROBLEMS list.
    formData.append("problem", d.problem === "streetlight" ? "light" : d.problem);
    formData.append("description", d.description || "");
    formData.append("address", d.address || "");
    formData.append("latitude", d.lat || "");
    formData.append("longitude", d.lng || "");

    const photo = photoInput.files[0];
    if (photo) formData.append("photo", photo);

    try {
      const response = await fetch(`${API}/api/complaint`, { method: "POST", body: formData });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success) throw new Error(result.error || "Submission failed.");
      processEvent({ type: "button", value: "submit:done", extra: { code: result.code || result.id } });
    } catch (err) {
      addBubble(lang() === "ta" ? "புகாரை சமர்ப்பிக்க முடியவில்லை. மீண்டும் முயற்சிக்கவும்." : "Could not submit. Please try again.", "system");
      // Let the citizen retry the submit from the summary step.
      state.step = "summary";
      renderControls("confirm");
    }
  }

  // -------------------------------------------------------------- photo input
  photoInput.addEventListener("change", () => {
    if (photoInput.files[0]) {
      processEvent({ type: "button", value: "photo:taken" });
    }
  });

  // -------------------------------------------------------------- mic button
  micButton.addEventListener("click", () => {
    if (listening) stopListening();
    else startListening();
  });

  // -------------------------------------------------------------- kick off
  // Start at the language step: speak the welcome and show the language buttons.
  render({ state, say: "chooseLanguage", buttons: "language", action: "listen" });
})();
