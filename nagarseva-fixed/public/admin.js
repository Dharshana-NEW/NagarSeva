const API = window.location.pathname.startsWith("/nagar-seva") ? "/nagar-seva" : "";

let map;
let markers = [];
let allComplaints = [];
let adminToken = "";
let mapFitted = false;

function language() {
  return window.NagarSevaExtension?.getLanguage() || "ta";
}

function t(key) {
  return window.NagarSevaExtension?.t(key) || key;
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function uploadUrl(value) {
  return typeof value === "string" && value.startsWith("/uploads/")
    ? `${API}${value}`
    : "";
}

// Every admin request carries the session token the server issued at login. A 401 means the token
// is missing/expired (or the server restarted), so go back to the login screen.
async function authFetch(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { ...(options.headers || {}), Authorization: `Bearer ${adminToken}` },
  });
  if (response.status === 401) {
    alert(t("sessionExpired"));
    location.reload();
    throw new Error("Session expired");
  }
  return response;
}

function analysisMarkup(complaint) {
  const analysis = complaint.analysis;
  const description = complaint.description
    ? `<div class="complaint-description"><strong>${escapeHtml(t("descriptionTitle"))}</strong><p>${escapeHtml(complaint.description)}</p></div>`
    : "";

  if (!analysis) return description;

  const lang = language();
  const value = (item) => typeof item === "string" ? item : (item?.[lang] || item?.en || "");
  const priorityKeys = { High: "priorityHigh", Medium: "priorityMedium", Low: "priorityLow" };
  const category = analysis.categoryLabel?.[lang] || analysis.categoryLabel?.en || analysis.category || "";
  const priority = priorityKeys[analysis.priority] ? t(priorityKeys[analysis.priority]) : (analysis.priority || "");

  // The citizen's button ("light") and the text-based category ("streetlight") use different names.
  const selected = complaint.problem === "light" ? "streetlight" : complaint.problem;
  const mismatch = analysis.category && analysis.category !== "unknown" && analysis.category !== selected
    ? `<small class="analysis-warning">⚠️ ${escapeHtml(t("categoryMismatch"))}</small>`
    : "";

  return `${description}
    <section class="admin-analysis">
      <strong>${escapeHtml(t("analyzeButton"))}: ${escapeHtml(category)}</strong>
      <div class="admin-analysis-grid">
        <div><b>${escapeHtml(t("possibleCause"))}</b><p>${escapeHtml(value(analysis.possibleCause))}</p></div>
        <div><b>${escapeHtml(t("recommendedAction"))}</b><p>${escapeHtml(value(analysis.recommendedAction))}</p></div>
        <div><b>${escapeHtml(t("suggestedPriority"))}</b><p>${escapeHtml(priority)}</p></div>
      </div>
      ${mismatch}
      <small>${escapeHtml(value(analysis.notice) || t("ruleBasedNotice"))}</small>
    </section>`;
}

// LOGIN
async function doAdminLogin() {
  const adminId = document.getElementById("adminIdInput").value.trim();
  const password = document.getElementById("adminPassInput").value;

  let data = {};
  try {
    const res = await fetch(`${API}/api/admin/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ adminId, password }),
    });
    data = await res.json();
  } catch {
    alert("Could not reach the server ❌");
    return;
  }

  if (data.success && data.token) {
    adminToken = data.token;
    document.getElementById("adminPassInput").value = "";
    document.getElementById("adminLoginScreen").classList.remove("active");
    document.getElementById("adminDashboard").classList.add("active");

    document.getElementById("adminHeaderRight").style.display = "flex";
    document.getElementById("adminHeaderName").innerText = adminId;

    setTimeout(() => {
      initMap();
      loadComplaints();
      loadStats();
    }, 300);
  } else {
    alert(data.error || "Invalid login ❌");
  }
}

document.addEventListener("DOMContentLoaded", () => {
  ["adminIdInput", "adminPassInput"].forEach((id) => {
    document.getElementById(id)?.addEventListener("keydown", (event) => {
      if (event.key === "Enter") doAdminLogin();
    });
  });
});

document.addEventListener("nagar-language-change", () => {
  if (document.getElementById("adminDashboard")?.classList.contains("active")) {
    refreshView();
  }
});

// MAP INIT
function initMap() {
  if (map) return;

  map = L.map("adminMap").setView([11.0, 78.0], 7);

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(map);
}

// LOAD DATA
async function loadComplaints() {
  const res = await authFetch(`${API}/api/complaints`);
  const data = await res.json();
  allComplaints = data.complaints || [];
  refreshView();
}

// The Search / Clear buttons used to do nothing: loadComplaints ignored the filter boxes and
// clearFilters() did not exist (ReferenceError).
function filteredComplaints() {
  const mobile = document.getElementById("filterMobile").value.trim();
  const problem = document.getElementById("filterProblem").value;
  const status = document.getElementById("filterStatus").value;

  return allComplaints.filter((c) =>
    (!mobile || String(c.mobile || "").includes(mobile)) &&
    (!problem || c.problem === problem) &&
    (!status || c.status === status));
}

function refreshView() {
  const complaints = filteredComplaints();
  renderList(complaints);
  renderMap(complaints);
}

function applyFilters() {
  refreshView();
}

function clearFilters() {
  document.getElementById("filterMobile").value = "";
  document.getElementById("filterProblem").value = "";
  document.getElementById("filterStatus").value = "";
  refreshView();
}

// ================= LIST =================
// Every complaint gets its own card. The old code merged complaints that shared a mobile number and
// problem type into ONE card, so only the first of them could ever be marked In Progress/Resolved
// or deleted. Repeat reports are now shown as a "reports nearby" badge instead, based on location.
function renderList(complaints) {
  const list = document.getElementById("adminComplaintList");
  list.innerHTML = "";

  if (!complaints.length) {
    list.textContent = t("noComplaints");
    return;
  }

  const sorted = [...complaints].sort((a, b) =>
    (b.nearbyCount || 0) - (a.nearbyCount || 0) ||
    String(b.createdAt).localeCompare(String(a.createdAt)));

  sorted.forEach(c => {
    const div = document.createElement("div");
    const complaintId = /^[0-9a-f-]{36}$/i.test(String(c.id || "")) ? c.id : "";
    const photo = uploadUrl(c.photoUrl);
    const audio = uploadUrl(c.audioUrl);
    const nearby = c.nearbyCount || 0;

    div.className = `card ${nearby >= 3 ? 'high-alert' : ''}`;

    div.innerHTML = `
      <b>${escapeHtml(c.problem)}</b>
      <small class="ref-code">#${escapeHtml(String(c.id || "").slice(0, 8).toUpperCase())}</small><br>
      👤 ${escapeHtml(c.name)}<br>
      📞 ${escapeHtml(c.mobile)}<br>
      📍 ${escapeHtml(c.address)}<br>

      📊 Status: ${escapeHtml(c.status)}<br>

      🔥 Priority: <b>${escapeHtml(c.priority || "N/A")}</b><br>
      📈 ${escapeHtml(t("evidenceScore"))}: ${escapeHtml(c.confidence || "N/A")}<br>

      📝 EN: ${escapeHtml(c.voiceTextEN || "-")}<br>
      📝 TA: ${escapeHtml(c.voiceTextTA || "-")}<br>

      ${analysisMarkup(c)}

      ${c.status === "resolved" && c.resolution ? evidenceMarkup(c) : ""}

      ${nearby > 1 ? `<span class="nearby-badge">⚠️ ${escapeHtml(nearby)} ${escapeHtml(t("nearbyReports"))}</span><br>` : ""}

      ${photo ? `<img src="${escapeHtml(photo)}" alt="Complaint photo" width="100%">` : ""}

      ${audio ? `
        <audio controls style="width:100%;">
          <source src="${escapeHtml(audio)}">
        </audio>
      ` : "No Voice"}

      <br><br>

      ${complaintId ? `
        <button onclick="updateStatus('${escapeHtml(complaintId)}','pending')">Pending</button>
        <button onclick="updateStatus('${escapeHtml(complaintId)}','in_progress')">In Progress</button>
        ${c.status === "resolved"
          ? `<button onclick="reopenComplaint('${escapeHtml(complaintId)}')">${escapeHtml(t("reopenButton"))}</button>`
          : `<button onclick="openResolveDialog('${escapeHtml(complaintId)}')">Resolved</button>`}
        <button onclick="deleteComplaint('${escapeHtml(complaintId)}')">Delete</button>
      ` : ""}
    `;

    list.appendChild(div);
  });
}

// ================= MAP =================
function renderMap(complaints) {
  if (!map) return;

  markers.forEach(m => map.removeLayer(m));
  markers = [];

  complaints.forEach(c => {
    if (!Number.isFinite(c.latitude) || !Number.isFinite(c.longitude)) return;

    let color = "red";
    const highAlert = (c.nearbyCount || 0) >= 3;

    // 🚨 HIGH ALERT
    if (highAlert) {
      color = "darkred";
    } else {
      if (c.problem === "water") color = "blue";
      if (c.problem === "road") color = "orange";
      if (c.problem === "light") color = "yellow";
    }

    const marker = L.circleMarker([c.latitude, c.longitude], {
      radius: highAlert ? 12 : 8,
      color,
      fillColor: color,
      fillOpacity: 0.6,
    }).addTo(map);

    marker.bindPopup(`
      <b>${escapeHtml(c.problem)}</b><br>
      ${escapeHtml(c.address)}<br>
      Status: ${escapeHtml(c.status)}<br>
      Priority: ${escapeHtml(c.priority)}<br>
      ${highAlert ? "🚨 High Alert Area" : ""}
    `);

    markers.push(marker);
  });

  // Zoom to the complaints once, instead of showing the whole of Tamil Nadu.
  if (markers.length && !mapFitted) {
    map.fitBounds(L.featureGroup(markers).getBounds().pad(0.3), { maxZoom: 16 });
    mapFitted = true;
  }
}

// ================= STATS =================
async function loadStats() {
  const res = await fetch(`${API}/api/complaints/stats`);
  const s = await res.json();

  document.getElementById("sTotalNum").innerText = s.total;
  document.getElementById("sPendingNum").innerText = s.pending;
  document.getElementById("sProgressNum").innerText = s.in_progress;
  document.getElementById("sResolvedNum").innerText = s.resolved;
}

// UPDATE
async function updateStatus(id, status) {
  const res = await authFetch(`${API}/api/status`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, status }),
  });
  if (res.status === 400) {
    // The server only says this for "resolved": it must go through the resolve endpoint.
    const result = await res.json().catch(() => ({}));
    alert(result.error || "Could not update the status.");
    openResolveDialog(id);
    return;
  }
  if (!res.ok) alert("Could not update the status.");

  await loadComplaints();
  loadStats();
}

// DELETE
async function deleteComplaint(id) {
  if (!confirm("Delete this complaint permanently?")) return;

  const res = await authFetch(`${API}/api/complaint/${encodeURIComponent(id)}`, { method: "DELETE" });
  if (!res.ok) alert("Could not delete the complaint.");

  await loadComplaints();
  loadStats();
}

// LOGOUT
async function adminLogout() {
  try {
    await fetch(`${API}/api/admin/logout`, { method: "POST", headers: { Authorization: `Bearer ${adminToken}` } });
  } catch {
    // Logging out locally is enough if the server cannot be reached.
  }
  adminToken = "";
  location.reload();
}

// TAB SWITCH
function showAdminTab(tab, btn) {
  document.getElementById("mapView").style.display = tab === "mapView" ? "block" : "none";
  document.getElementById("listView").style.display = tab === "listView" ? "block" : "none";

  document.querySelectorAll(".nav-tab").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");

  if (tab === "mapView" && map) {
    setTimeout(() => map.invalidateSize(), 200);
  }
}

// ================= RESOLVE DIALOG (Module 5) =================
// Resolving needs evidence: an after photo, optional note, automatic GPS, and a browser-computed
// before/after image difference. The automated check is rule-based and honest about it: a low
// score blocks the resolve until the admin writes an override reason (stored for audit, never
// shown to citizens).
let resolveTargetId = "";
let resolveCoords = null;
let resolveAutoCheckDone = false;

function openResolveDialog(id) {
  resolveTargetId = id;
  resolveCoords = null;
  resolveAutoCheckDone = false;

  const set = (elementId, key) => { document.getElementById(elementId).textContent = t(key); };
  set("resolveTitle", "resolveTitle");
  set("resolveAfterPhotoLabel", "resolveAfterPhoto");
  set("resolveAfterPhotoHint", "resolveAfterPhotoHint");
  set("resolveNoteLabel", "resolveNote");
  set("resolveAutoCheckTitle", "resolveAutoCheck");
  set("resolveAutoCheckHint", "resolveAutoCheckHint");
  set("resolveOverrideLabel", "resolveOverrideReason");
  set("resolveSubmitBtn", "resolveSubmit");
  set("resolveCloseBtn", "resolveClose");
  document.getElementById("resolveNote").placeholder = t("resolveNotePlaceholder");
  document.getElementById("resolveOverrideReason").placeholder = t("resolveOverridePlaceholder");
  document.getElementById("resolveNote").value = "";
  document.getElementById("resolveOverrideReason").value = "";
  document.getElementById("resolveAfterPhoto").value = "";
  document.getElementById("resolveCheckResult").textContent = "";
  document.getElementById("resolveOverrideBox").style.display = "none";
  document.getElementById("resolveSubmitBtn").disabled = false;

  const locationStatus = document.getElementById("resolveLocationStatus");
  locationStatus.textContent = t("resolveLocationGetting");
  if (!navigator.geolocation) {
    locationStatus.textContent = t("resolveLocationNone");
  } else {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolveCoords = { lat: position.coords.latitude, lng: position.coords.longitude };
        locationStatus.textContent = `${t("resolveLocationAttached")} (${resolveCoords.lat.toFixed(5)}, ${resolveCoords.lng.toFixed(5)})`;
      },
      () => { locationStatus.textContent = t("resolveLocationNone"); },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }

  document.getElementById("resolveOverlay").style.display = "flex";
}

function closeResolveDialog() {
  document.getElementById("resolveOverlay").style.display = "none";
  resolveTargetId = "";
}

// Mean absolute greyscale difference of the two images drawn on 64x64 canvases, scaled to 0-100.
async function computeImageChangeScore(beforeUrl, afterFile) {
  const load = (src) => new Promise((done, fail) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => done(image);
    image.onerror = () => fail(new Error("image load failed"));
    image.src = src;
  });

  const afterObjectUrl = URL.createObjectURL(afterFile);
  try {
    const [beforeImage, afterImage] = await Promise.all([load(beforeUrl), load(afterObjectUrl)]);
    const grey = (image) => {
      const canvas = document.createElement("canvas");
      canvas.width = 64;
      canvas.height = 64;
      const context = canvas.getContext("2d");
      context.drawImage(image, 0, 0, 64, 64);
      const data = context.getImageData(0, 0, 64, 64).data;
      const pixels = new Array(64 * 64);
      for (let i = 0; i < pixels.length; i += 1) {
        const o = i * 4;
        pixels[i] = 0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2];
      }
      return pixels;
    };
    const beforePixels = grey(beforeImage);
    const afterPixels = grey(afterImage);
    let total = 0;
    for (let i = 0; i < beforePixels.length; i += 1) total += Math.abs(beforePixels[i] - afterPixels[i]);
    return Math.min(100, Math.round((total / beforePixels.length / 255) * 100));
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(afterObjectUrl);
  }
}

// Pre-flight the automated check while the admin is still in the dialog, so there are no surprises
// at submit time. Runs on file selection and again on submit.
async function runResolveAutoCheck() {
  const resultBox = document.getElementById("resolveCheckResult");
  const afterFile = document.getElementById("resolveAfterPhoto").files[0];
  const complaint = allComplaints.find((c) => c.id === resolveTargetId);
  if (!afterFile || !complaint) {
    resultBox.textContent = "";
    resolveAutoCheckDone = false;
    return null;
  }

  const beforeUrl = uploadUrl(complaint.photoUrl);
  const imageChangeScore = beforeUrl ? await computeImageChangeScore(beforeUrl, afterFile) : null;

  // The same rule weights as the server, evaluated locally for the preview.
  let local = { score: null, status: "needs_review" };
  if (imageChangeScore !== null) {
    let score = (beforeUrl ? 20 : 10) + (resolveCoords ? 30 : 0) + 10;
    score += imageChangeScore > 15 ? 40 : 0;
    const status = score >= 70 ? "verified" : score >= 40 ? "needs_review" : "unverified";
    local = { score, status };
  }

  resolveAutoCheckDone = true;
  resultBox.textContent = imageChangeScore === null
    ? `${t("evidenceCheckImage")}: ${t("evidenceCheckUnknown")}`
    : `${t("evidenceCheckImage")}: ${imageChangeScore}/100 — ${t(local.status === "verified" ? "resolveCheckPassed" : "resolveCheckNeedsReview")}`;
  return imageChangeScore;
}

async function submitResolution() {
  if (!resolveTargetId) return;
  const afterFile = document.getElementById("resolveAfterPhoto").files[0];
  if (!afterFile) {
    alert(t("resolveAfterPhotoHint"));
    return;
  }

  const submitButton = document.getElementById("resolveSubmitBtn");
  submitButton.disabled = true;
  submitButton.textContent = t("resolveSubmitting");

  const imageChangeScore = await runResolveAutoCheck();
  const form = new FormData();
  form.append("afterPhoto", afterFile);
  form.append("note", document.getElementById("resolveNote").value.trim());
  if (resolveCoords) {
    form.append("afterLatitude", String(resolveCoords.lat));
    form.append("afterLongitude", String(resolveCoords.lng));
  }
  if (imageChangeScore !== null) form.append("imageChangeScore", String(imageChangeScore));

  try {
    const response = await authFetch(`${API}/api/complaints/${encodeURIComponent(resolveTargetId)}/resolve`, {
      method: "POST",
      body: form,
    });
    const result = await response.json().catch(() => ({}));

    if (response.status === 409) {
      // The evidence check failed: reveal the override box with what the server found.
      document.getElementById("resolveOverrideBox").style.display = "block";
      document.getElementById("resolveCheckResult").textContent =
        `${t("resolveCheckFailed")} (${result.verification?.score ?? "?"}/100)`;
      submitButton.disabled = false;
      submitButton.textContent = t("resolveSubmit");
      return;
    }
    if (!response.ok) {
      alert(result.error || t("resolveFailure"));
      submitButton.disabled = false;
      submitButton.textContent = t("resolveSubmit");
      return;
    }

    alert(t("resolveSuccess"));
    closeResolveDialog();
    await loadComplaints();
    loadStats();
  } catch {
    alert(t("resolveFailure"));
    submitButton.disabled = false;
    submitButton.textContent = t("resolveSubmit");
  }
}

async function reopenComplaint(id) {
  if (!confirm(t("reopenConfirm"))) return;
  const response = await authFetch(`${API}/api/complaints/${encodeURIComponent(id)}/reopen`, { method: "POST" });
  if (!response.ok) alert(t("reopenFailure"));
  await loadComplaints();
  loadStats();
}

// Coloured badge + per-check marks for a stored verification result.
function evidenceMarkup(complaint) {
  const resolution = complaint.resolution || {};
  const verification = resolution.verification || { checks: {}, reasons: [] };
  const score = typeof verification.score === "number" ? verification.score : null;
  const statusKey = { verified: "evidenceVerified", needs_review: "evidenceNeedsReview", unverified: "evidenceUnverified" }[verification.status] || "evidenceCheckUnknown";
  const statusClass = { verified: "v-verified", needs_review: "v-review", unverified: "v-unverified" }[verification.status] || "v-unverified";

  const mark = (value, pass, unknown) => {
    if (value === "unknown" || value === undefined || value === null) return unknown;
    return value ? pass : unknown;
  };
  const markHtml = (labelKey, ok) => `
    <span class="verify-check">
      <span class="verify-mark">${ok === null ? "❓" : ok ? "✅" : "❌"}</span>
      ${escapeHtml(t(labelKey))}: ${escapeHtml(ok === null ? t("evidenceCheckUnknown") : ok ? t("evidenceCheckPass") : t("evidenceCheckFail"))}
    </span>`;

  const checks = verification.checks || {};
  const before = uploadUrl(complaint.photoUrl);
  const after = uploadUrl(resolution.afterPhotoUrl);

  return `
    <div class="evidence-block">
      <div class="evidence-photos">
        ${before ? `<figure><img src="${escapeHtml(before)}" alt="before"><figcaption>${escapeHtml(t("evidenceBefore"))}</figcaption></figure>` : ""}
        ${after ? `<figure><img src="${escapeHtml(after)}" alt="after"><figcaption>${escapeHtml(t("evidenceAfter"))}</figcaption></figure>` : ""}
      </div>
      <div class="evidence-verdict ${statusClass}">
        <b>${escapeHtml(t("evidenceAutoCheck"))}</b>
        <span class="verify-badge">${escapeHtml(t(statusKey))}${score === null ? "" : ` — ${score}/100`}</span>
        <div class="verify-checks">
          ${markHtml("evidenceCheckPhotos", checks.photos >= 20 ? true : checks.photos > 0 ? true : null)}
          ${markHtml("evidenceCheckLocation", checks.location > 0 ? true : "unknown")}
          ${markHtml("evidenceCheckTime", checks.time > 0)}
          ${markHtml("evidenceCheckImage", checks.imageChange > 0)}
        </div>
        <ul class="verify-reasons">
          ${(verification.reasons || []).map((reason) => `<li>${escapeHtml(language() === "ta" ? reason.ta : reason.en)}</li>`).join("")}
        </ul>
        ${resolution.note ? `<p><b>${escapeHtml(t("evidenceNote"))}:</b> ${escapeHtml(resolution.note)}</p>` : ""}
        ${resolution.overrideReason ? `<p class="override-note"><b>${escapeHtml(t("evidenceOverride"))}:</b> ${escapeHtml(resolution.overrideReason)}</p>` : ""}
      </div>
    </div>`;
}
