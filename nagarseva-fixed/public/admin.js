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
        <button onclick="updateStatus('${escapeHtml(complaintId)}','resolved')">Resolved</button>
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
