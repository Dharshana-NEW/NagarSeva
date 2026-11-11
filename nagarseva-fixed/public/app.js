const API = window.location.pathname.startsWith("/nagar-seva") ? "/nagar-seva" : "";

let selectedProblem = "";
let selectedLocation = null;
let selectedAddress = "";
let map;
let marker;
let mediaRecorder;
let audioChunks = [];
let audioBase64 = null;
let audioEncodingPromise = Promise.resolve(null);
let recognition;
let voiceTextEN = "";
let voiceTextTA = "";
let assistantVoiceRequested = false;
let lastAssistantReply = "";
let lastAnalysis = null;

function lang() {
  return window.NagarSevaExtension?.getLanguage() || "ta";
}

function t(key) {
  return window.NagarSevaExtension?.t(key) || key;
}

function speechConstructor() {
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

function applyExtensionLanguage() {
  const language = lang();
  const textById = {
    descriptionTitle: "descriptionTitle",
    descriptionHint: "descriptionHint",
    analyzeButton: "analyzeButton",
    assistantTitle: "assistantTitle",
    assistantHint: "assistantHint",
    assistantAskButton: "assistantAsk",
    assistantListenButton: "assistantListen",
    assistantReadButton: "assistantReadReply",
  };

  Object.entries(textById).forEach(([id, key]) => {
    const element = document.getElementById(id);
    if (element) element.textContent = t(key);
  });

  const description = document.getElementById("complaintDescription");
  const assistantInput = document.getElementById("assistantInput");
  if (description) {
    description.placeholder = t("descriptionPlaceholder");
    description.lang = language === "ta" ? "ta" : "en";
  }
  if (assistantInput) assistantInput.placeholder = t("assistantPlaceholder");

  const labels = {
    possibleCauseLabel: "possibleCause",
    recommendedActionLabel: "recommendedAction",
    suggestedPriorityLabel: "suggestedPriority",
  };
  Object.entries(labels).forEach(([id, key]) => {
    const element = document.getElementById(id);
    if (element) element.textContent = t(key);
  });

  if (lastAnalysis) renderAnalysis(lastAnalysis);
}

document.addEventListener("nagar-language-change", applyExtensionLanguage);
applyExtensionLanguage();

function doLogin() {
  const mobile = document.getElementById("loginMobile").value.trim();
  const name = document.getElementById("loginName").value.trim();

  // Indian mobile numbers start with 6-9 (the server enforces the same rule).
  if (!/^[6-9]\d{9}$/.test(mobile)) {
    alert(t("invalidMobile"));
    return;
  }

  localStorage.setItem("userMobile", mobile);
  localStorage.setItem("userName", name);
  document.getElementById("loginScreen").classList.remove("active");
  document.getElementById("appScreen").classList.add("active");

  setTimeout(() => {
    initMap();
    autoLocation();
  }, 300);
  loadHistory();
}

function initMap() {
  if (map) {
    map.invalidateSize();
    return;
  }

  map = L.map("map").setView([13.0827, 80.2707], 13);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(map);
  map.on("click", (event) => setLocation(event.latlng.lat, event.latlng.lng));
}

function autoLocation() {
  if (!navigator.geolocation) {
    document.getElementById("addressText").textContent = t("locationError");
    return;
  }

  navigator.geolocation.getCurrentPosition(
    (position) => setLocation(position.coords.latitude, position.coords.longitude),
    () => {
      document.getElementById("addressText").textContent = t("locationError");
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
  );
}

function getCurrentLocation() {
  autoLocation();
}

async function setLocation(latitude, longitude) {
  selectedLocation = { lat: latitude, lng: longitude };
  // Clear the old address first: if the reverse lookup fails, the previous place's address must not
  // be submitted together with the new coordinates.
  selectedAddress = "";
  if (!map) initMap();
  if (marker) map.removeLayer(marker);
  marker = L.marker([latitude, longitude]).addTo(map);

  const addressElement = document.getElementById("addressText");
  addressElement.textContent = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;

  try {
    const url = new URL("https://nominatim.openstreetmap.org/reverse");
    url.search = new URLSearchParams({
      format: "json",
      lat: String(latitude),
      lon: String(longitude),
    });
    const response = await fetch(url);
    if (!response.ok) return;
    const result = await response.json();
    selectedAddress = result.display_name || "";
    if (selectedAddress) addressElement.textContent = selectedAddress;
  } catch {
    selectedAddress = "";
  }
}

function selectProblem(problem, button) {
  selectedProblem = problem;
  document.querySelectorAll(".problem-btn").forEach((item) => item.classList.remove("selected"));
  if (button) button.classList.add("selected");
}

function setDescriptionFromSpeech(text) {
  const description = document.getElementById("complaintDescription");
  const existing = description.value.trim();
  description.value = [existing, text.trim()].filter(Boolean).join(" ");

  if (/[\u0B80-\u0BFF]/.test(text)) {
    voiceTextTA = text.trim();
    voiceTextEN = "";
  } else {
    voiceTextEN = text.trim();
    voiceTextTA = "";
  }

  document.getElementById("recordStatus").textContent = t("voiceAdded");
}

function createComplaintRecognition() {
  const SpeechRecognition = speechConstructor();
  if (!SpeechRecognition) return null;

  const instance = new SpeechRecognition();
  instance.continuous = false;
  instance.interimResults = false;
  instance.lang = lang() === "ta" ? "ta-IN" : "en-IN";
  instance.onresult = (event) => {
    const transcript = event.results?.[0]?.[0]?.transcript || "";
    if (transcript) setDescriptionFromSpeech(transcript);
  };
  instance.onerror = (event) => {
    // "no-speech" / "aborted" just mean nothing was recognised; they are not a microphone problem.
    if (event.error === "no-speech" || event.error === "aborted") return;
    document.getElementById("recordStatus").textContent = t("micUnavailable");
  };
  return instance;
}

async function startRecording() {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    document.getElementById("recordStatus").textContent = t("micUnavailable");
    return;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    mediaRecorder = new MediaRecorder(stream);
    audioChunks = [];
    mediaRecorder.ondataavailable = (event) => {
      if (event.data?.size) audioChunks.push(event.data);
    };
    mediaRecorder.onstop = () => {
      const blob = new Blob(audioChunks, { type: mediaRecorder.mimeType || "audio/webm" });
      audioEncodingPromise = blobToDataUrl(blob)
        .then((result) => { audioBase64 = result; return result; })
        .catch(() => null);
      stream.getTracks().forEach((track) => track.stop());
    };

    mediaRecorder.start();
    recognition = createComplaintRecognition();
    if (recognition) {
      try {
        recognition.start();
      } catch {
        // The audio recording can continue even if browser transcription cannot start.
      }
    }
    document.getElementById("recordStatus").textContent = recognition
      ? t("listening")
      : t("speechUnsupported");
  } catch {
    document.getElementById("recordStatus").textContent = t("micUnavailable");
  }
}

function stopRecording() {
  if (mediaRecorder?.state === "recording") mediaRecorder.stop();
  if (recognition) {
    try { recognition.stop(); } catch { /* It may already be stopped. */ }
  }
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Audio could not be read."));
    reader.onload = () => resolve(reader.result);
    reader.readAsDataURL(blob);
  });
}

async function analyzeCurrentComplaint() {
  const description = document.getElementById("complaintDescription").value.trim();
  const status = document.getElementById("analyzeStatus");
  const button = document.getElementById("analyzeButton");
  if (!description) {
    status.textContent = t("analysisRequired");
    return;
  }

  button.disabled = true;
  status.textContent = t("analyzing");
  try {
    const response = await fetch(`${API}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ description, problem: selectedProblem }),
    });
    const result = await response.json();
    if (!response.ok || !result.analysis) throw new Error("Analysis failed.");
    lastAnalysis = result.analysis;
    renderAnalysis(lastAnalysis);
    status.textContent = "";
  } catch {
    status.textContent = t("analysisFailure");
  } finally {
    button.disabled = false;
  }
}

function renderAnalysis(analysis) {
  const language = lang();
  const localized = (value) => typeof value === "string" ? value : (value?.[language] || value?.en || "");
  const priorityKey = {
    High: "priorityHigh",
    Medium: "priorityMedium",
    Low: "priorityLow",
  }[analysis.priority];

  document.getElementById("analysisCategory").textContent =
    analysis.categoryLabel?.[language] || analysis.categoryLabel?.en || t("analysisFailure");
  document.getElementById("analysisCause").textContent = localized(analysis.possibleCause);
  document.getElementById("analysisAction").textContent = localized(analysis.recommendedAction);
  document.getElementById("analysisPriority").textContent = priorityKey ? t(priorityKey) : analysis.priority;
  document.getElementById("analysisNotice").textContent = localized(analysis.notice) || t("ruleBasedNotice");
  document.getElementById("analysisPreview").hidden = false;
}

async function submitComplaint() {
  if (!selectedProblem || !selectedLocation) {
    alert(t("selectProblemAndLocation"));
    return;
  }

  const submitButton = document.querySelector(".btn-saffron");
  if (submitButton) submitButton.disabled = true;

  try {
    await audioEncodingPromise;
    const formData = new FormData();
    const description = document.getElementById("complaintDescription").value.trim().slice(0, 3000);
    formData.append("name", localStorage.getItem("userName") || "");
    formData.append("mobile", localStorage.getItem("userMobile") || "");
    formData.append("problem", selectedProblem);
    formData.append("description", description);
    formData.append("address", selectedAddress || "");
    formData.append("latitude", selectedLocation.lat);
    formData.append("longitude", selectedLocation.lng);
    formData.append("voiceTextEN", voiceTextEN);
    formData.append("voiceTextTA", voiceTextTA);
    if (audioBase64) formData.append("voiceNote", audioBase64);

    const photo = document.getElementById("photoInput").files[0];
    if (photo) formData.append("photo", photo);

    const response = await fetch(`${API}/api/complaint`, { method: "POST", body: formData });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.success) throw new Error(result.error || "Submission failed.");

    document.getElementById("successMessage").textContent = `✅ ${t("submitted")}`;
    document.getElementById("submissionDetails").textContent =
      `${t("complaintId")}: ${result.code || result.id} · ${t("suggestedPriority")}: ${priorityLabel(result.priority)}`;
    document.getElementById("successToast").classList.add("show");
    document.getElementById("successToast").scrollIntoView({ behavior: "smooth", block: "start" });
    resetComplaintForm();
    loadHistory();
  } catch {
    alert(t("submissionError"));
  } finally {
    if (submitButton) submitButton.disabled = false;
  }
}

// After a successful submit the form used to keep everything (description, recording, problem type),
// so pressing Submit again silently sent the same complaint and the same audio a second time.
// That is where the 2-3 identical complaints a few seconds apart in complaints.json came from.
// The location is kept so the citizen can report a second problem at the same place.
function resetComplaintForm() {
  selectedProblem = "";
  document.querySelectorAll(".problem-btn").forEach((item) => item.classList.remove("selected"));
  document.getElementById("complaintDescription").value = "";
  document.getElementById("photoInput").value = "";
  document.getElementById("recordStatus").textContent = "";
  document.getElementById("analyzeStatus").textContent = "";
  document.getElementById("analysisPreview").hidden = true;
  audioBase64 = null;
  audioEncodingPromise = Promise.resolve(null);
  voiceTextEN = "";
  voiceTextTA = "";
  lastAnalysis = null;
}

function priorityLabel(priority) {
  const key = { High: "priorityHigh", Medium: "priorityMedium", Low: "priorityLow" }[priority];
  return key ? t(key) : String(priority || "");
}

async function loadHistory() {
  const list = document.getElementById("historyList");
  if (!list) return;
  list.textContent = t("historyLoading");

  try {
    // Ask the server for only this citizen's complaints (it used to download everyone's records,
    // names and mobile numbers included, and filter them in the browser).
    const mobile = localStorage.getItem("userMobile") || "";
    const response = await fetch(`${API}/api/complaints/mine?mobile=${encodeURIComponent(mobile)}`, { cache: "no-store" });
    if (!response.ok) throw new Error("History unavailable.");
    const result = await response.json();
    const complaints = result.complaints || [];
    list.replaceChildren();

    if (!complaints.length) {
      list.textContent = t("historyEmpty");
      return;
    }

    complaints.forEach((complaint) => {
      const card = document.createElement("article");
      card.className = "complaint-card";
      const header = document.createElement("div");
      header.className = "complaint-header";
      const details = document.createElement("div");
      details.className = "c-info";
      const title = document.createElement("div");
      title.className = "c-problem";
      title.textContent = `${problemLabel(complaint.problem)} · ${t("complaintId")}: ${complaint.code || complaint.id}`;
      const status = document.createElement("span");
      status.className = `status-badge status-${complaint.status}`;
      status.textContent = statusLabel(complaint.status);
      details.append(title, status);
      header.append(details);
      card.append(header);

      if (complaint.description) {
        const description = document.createElement("p");
        description.className = "c-address";
        description.textContent = complaint.description;
        card.append(description);
      }
      if (complaint.address) {
        const address = document.createElement("p");
        address.className = "c-address";
        address.textContent = complaint.address;
        card.append(address);
      }
      list.append(card);
    });
  } catch {
    list.textContent = t("historyError");
  }
}

function problemLabel(problem) {
  const labels = {
    garbage: lang() === "ta" ? "குப்பை" : "Garbage",
    water: lang() === "ta" ? "தண்ணீர்" : "Water",
    road: lang() === "ta" ? "சாலை" : "Road",
    light: lang() === "ta" ? "தெருவிளக்கு" : "Streetlight",
  };
  return labels[problem] || String(problem || "");
}

function statusLabel(status) {
  const keys = { pending: "statusPending", in_progress: "statusInProgress", resolved: "statusResolved" };
  return keys[status] ? t(keys[status]) : String(status || "");
}

function showAssistantReply(message, shouldSpeak = false) {
  lastAssistantReply = message;
  document.getElementById("assistantReply").textContent = message;
  if (shouldSpeak) speakAssistantReply();
}

function speakAssistantReply() {
  if (!lastAssistantReply) return;
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
    showAssistantReply(`${lastAssistantReply}\n${t("speechUnsupported")}`);
    return;
  }

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(lastAssistantReply);
  utterance.lang = lang() === "ta" ? "ta-IN" : "en-IN";
  window.speechSynthesis.speak(utterance);
}

async function askAssistant() {
  const query = document.getElementById("assistantInput").value.trim();
  const shouldSpeak = assistantVoiceRequested;
  assistantVoiceRequested = false;

  const intent = window.NagarSevaIntent.parseAssistantQuery(query);

  if (intent.type === "id") {
    await replyWithStatusById(intent.id, shouldSpeak);
  } else if (intent.type === "status") {
    await replyWithLatestStatus(shouldSpeak);
  } else {
    showAssistantReply(t("assistantHelp"), shouldSpeak);
  }
}

function statusLine(complaint) {
  return `${problemLabel(complaint.problem)} · ${t("complaintId")}: ${complaint.code || complaint.id}\n${t("assistantStatus")}: ${statusLabel(complaint.status)}`;
}

async function replyWithStatusById(id, shouldSpeak) {
  try {
    const response = await fetch(`${API}/api/complaints/${encodeURIComponent(id)}/status`, { cache: "no-store" });
    if (response.status === 404) {
      showAssistantReply(t("assistantNotFound"), shouldSpeak);
      return;
    }
    if (!response.ok) throw new Error("Status lookup failed.");
    showAssistantReply(statusLine(await response.json()), shouldSpeak);
  } catch {
    showAssistantReply(t("assistantFailure"), shouldSpeak);
  }
}

// A voice-first citizen cannot be expected to read out a 36-character ID, so "what is the status of my
// complaint?" answers for the complaints of the number they signed in with (newest first).
async function replyWithLatestStatus(shouldSpeak) {
  const mobile = localStorage.getItem("userMobile") || "";
  if (!mobile) {
    showAssistantReply(t("assistantNeedId"), shouldSpeak);
    return;
  }

  try {
    const response = await fetch(`${API}/api/complaints/mine?mobile=${encodeURIComponent(mobile)}`, { cache: "no-store" });
    if (!response.ok) throw new Error("Status lookup failed.");
    const { complaints = [] } = await response.json();
    if (!complaints.length) {
      showAssistantReply(t("assistantNoComplaints"), shouldSpeak);
      return;
    }
    const lines = complaints.slice(0, 3).map(statusLine);
    showAssistantReply(`${t("assistantYourLatest")}\n\n${lines.join("\n\n")}`, shouldSpeak);
  } catch {
    showAssistantReply(t("assistantFailure"), shouldSpeak);
  }
}

function startAssistantVoice() {
  const SpeechRecognition = speechConstructor();
  if (!SpeechRecognition) {
    showAssistantReply(t("speechUnsupported"));
    return;
  }

  const instance = new SpeechRecognition();
  instance.continuous = false;
  instance.interimResults = false;
  instance.lang = lang() === "ta" ? "ta-IN" : "en-IN";
  assistantVoiceRequested = true;
  document.getElementById("assistantReply").textContent = t("listening");

  instance.onresult = (event) => {
    const transcript = event.results?.[0]?.[0]?.transcript || "";
    document.getElementById("assistantInput").value = transcript;
    askAssistant();
  };
  instance.onerror = (event) => {
    assistantVoiceRequested = false;
    const message = ["not-allowed", "service-not-allowed", "audio-capture"].includes(event.error)
      ? t("micUnavailable")
      : t("speechUnsupported");
    showAssistantReply(message);
  };

  try {
    instance.start();
  } catch {
    assistantVoiceRequested = false;
    showAssistantReply(t("micUnavailable"));
  }
}
