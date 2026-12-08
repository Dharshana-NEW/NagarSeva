const express = require("express");
const multer = require("multer");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const { randomUUID, randomBytes } = require("crypto");
const fs = require("fs");
const path = require("path");
const { analyzeComplaint } = require("./lib/analysis");
const { verifyResolution } = require("./lib/verification");

const app = express();
const PORT = Number(process.env.PORT) || 4004;
const BASE_PATH = String(process.env.BASE_PATH || "").replace(/\/+$/, "");
const uuidv4 = randomUUID;

// Paths (DATA_DIR / UPLOADS_DIR can be overridden, e.g. for tests)
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "data");
const COMPLAINTS_FILE = path.join(DATA_DIR, "complaints.json");
const ADMINS_FILE = path.join(DATA_DIR, "admins.json");
const UPLOADS_DIR = process.env.UPLOADS_DIR || path.join(__dirname, "uploads");

// Ensure folders
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
if (!fs.existsSync(COMPLAINTS_FILE)) fs.writeFileSync(COMPLAINTS_FILE, "[]");
if (!fs.existsSync(ADMINS_FILE)) fs.writeFileSync(ADMINS_FILE, "[]");

// Constants
const PROBLEMS = ["garbage", "water", "road", "light"];
const STATUSES = ["pending", "in_progress", "resolved"];
const MOBILE_RE = /^[6-9]\d{9}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NEARBY_KM = 0.05; // 50 m
const SESSION_MS = 8 * 60 * 60 * 1000;
const IMAGE_EXT = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/gif": ".gif" };
const AUDIO_EXT = { webm: "webm", ogg: "ogg", mp4: "m4a", mpeg: "mp3", mp3: "mp3", wav: "wav", "x-wav": "wav", aac: "aac" };

// Helpers
// A missing file is an empty list, but a CORRUPT file must throw: returning [] here used to make the
// next write replace every stored complaint with a single new one.
const readJSON = (file) => {
  let raw;
  try {
    raw = fs.readFileSync(file, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
  return raw.trim() ? JSON.parse(raw) : [];
};

// Write to a temp file and rename so a crash mid-write cannot leave half a JSON file.
const writeJSON = (file, data) => {
  const temp = `${file}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(data, null, 2));
  fs.renameSync(temp, file);
};

const shortCode = (id) => String(id).slice(0, 8).toUpperCase();
const isOpen = (complaint) => complaint.status !== "resolved";
const hasCoords = (complaint) => Number.isFinite(complaint.latitude) && Number.isFinite(complaint.longitude);

// DISTANCE
function calculateDistance(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// Unresolved complaints of the same type within 50 m. Resolved ones no longer count: a problem that
// was fixed last month must not make a brand-new report look like a "duplicate".
function nearbyOpenComplaints(complaints, problem, lat, lng) {
  return complaints.filter((c) =>
    c.problem === problem && isOpen(c) && hasCoords(c) &&
    calculateDistance(lat, lng, c.latitude, c.longitude) <= NEARBY_KM);
}

// Admin account
// - ADMIN_PASSWORD (env) sets/changes the password of the "admin" account at start-up.
// - On a fresh install with no ADMIN_PASSWORD, a random password is generated and printed once
//   (the old code shipped a fixed, publicly known default).
function ensureAdmin() {
  const admins = readJSON(ADMINS_FILE);
  const envPassword = process.env.ADMIN_PASSWORD;

  if (envPassword) {
    const passwordHash = bcrypt.hashSync(envPassword, 10);
    const existing = admins.find((a) => a.adminId === "admin");
    if (existing) existing.passwordHash = passwordHash;
    else admins.push({ id: uuidv4(), adminId: "admin", passwordHash });
    writeJSON(ADMINS_FILE, admins);
  } else if (admins.length === 0) {
    const generated = randomBytes(9).toString("base64url");
    admins.push({ id: uuidv4(), adminId: "admin", passwordHash: bcrypt.hashSync(generated, 10) });
    writeJSON(ADMINS_FILE, admins);
    console.log(`First run: admin account created. adminId: admin  password: ${generated}`);
    console.log("Set the ADMIN_PASSWORD environment variable to choose your own.");
  }
}
ensureAdmin();

// Admin sessions (in memory: a server restart logs admins out) + brute-force limiter
const sessions = new Map();
const loginFailures = new Map();
const MAX_FAILURES = 10;
const LOCK_MS = 15 * 60 * 1000;

function requireAdmin(req, res, next) {
  const match = /^Bearer (\S+)$/.exec(req.get("authorization") || "");
  const session = match && sessions.get(match[1]);
  if (!session || session.expires < Date.now()) {
    if (match) sessions.delete(match[1]);
    res.status(401).json({ error: "Admin login required." });
    return;
  }
  req.admin = session;
  next();
}

if (BASE_PATH) {
  app.use((req, res, next) => {
    if (req.url === BASE_PATH) {
      req.url = "/";
    } else if (req.url.startsWith(`${BASE_PATH}/`)) {
      req.url = req.url.slice(BASE_PATH.length) || "/";
    }
    next();
  });
}

app.use(cors());
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, "public")));
app.use("/uploads", (req, res, next) => {
  res.set("X-Content-Type-Options", "nosniff");
  next();
}, express.static(UPLOADS_DIR, {
  // Recordings saved by the earlier build were named like "id.webm;codecs=opus" and came back as
  // application/octet-stream; serve them as audio so they play in the admin dashboard.
  setHeaders: (res, filePath) => {
    if (/\.webm;codecs/.test(filePath)) res.type("audio/webm");
  },
}));

// Pages
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public/index.html"));
});

app.get("/admin", (req, res) => {
  res.sendFile(path.join(__dirname, "public/admin.html"));
});

// Multer: photos only, forced extension (never trust the uploaded file name), size limits.
// fieldSize matters: the voice note arrives as a base64 text field and busboy's 1 MB default made
// longer recordings fail the whole submission.
const storage = multer.diskStorage({
  destination: UPLOADS_DIR,
  filename: (req, file, cb) => cb(null, uuidv4() + IMAGE_EXT[file.mimetype]),
});
const upload = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024, fieldSize: 25 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    if (IMAGE_EXT[file.mimetype]) return cb(null, true);
    cb(Object.assign(new Error("Only JPG, PNG, WEBP or GIF photos are allowed."), { status: 400, expose: true }));
  },
});

// AUDIO SAVE: accepts "data:audio/webm;codecs=opus;base64,...". The old code took everything after
// the "/" as the extension, producing "webm;codecs=opus".
function saveBase64Audio(dataUrl) {
  try {
    const value = String(dataUrl || "");
    const comma = value.indexOf(",");
    if (comma < 0) return null;
    const header = /^data:audio\/([a-z0-9.+-]+)(?:;[^;,]+)*;base64$/i.exec(value.slice(0, comma));
    const ext = header && AUDIO_EXT[header[1].toLowerCase()];
    if (!ext) return null;

    const fileName = `${uuidv4()}.${ext}`;
    fs.writeFileSync(path.join(UPLOADS_DIR, fileName), Buffer.from(value.slice(comma + 1), "base64"));
    return `/uploads/${fileName}`;
  } catch {
    return null;
  }
}

// SUBMIT
app.post("/api/complaint", upload.single("photo"), (req, res) => {
  const discardPhoto = () => { if (req.file) fs.unlink(req.file.path, () => {}); };
  const reject = (message) => { discardPhoto(); res.status(400).json({ error: message }); };

  try {
    const body = req.body || {};
    const name = String(body.name || "").trim().slice(0, 100);
    const mobile = String(body.mobile || "").trim();
    const problem = String(body.problem || "").trim();
    const address = String(body.address || "").trim().slice(0, 500);
    const lat = Number.parseFloat(body.latitude);
    const lng = Number.parseFloat(body.longitude);

    if (!PROBLEMS.includes(problem)) return reject("Choose a valid problem type.");
    if (!MOBILE_RE.test(mobile)) return reject("Enter a valid 10-digit mobile number.");
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      return reject("A valid location is required.");
    }

    const submittedDescription = String(body.description || "").trim().slice(0, 3000);
    const legacyVoiceText = String(body.voiceText || "").trim().slice(0, 3000);
    const submittedEnglishVoice = String(body.voiceTextEN || "").trim().slice(0, 3000);
    const submittedTamilVoice = String(body.voiceTextTA || "").trim().slice(0, 3000);
    const fallbackVoiceText = submittedEnglishVoice || submittedTamilVoice || legacyVoiceText;
    const legacyTextIsTamil = /[஀-௿]/.test(legacyVoiceText);
    const analysis = analyzeComplaint(submittedDescription || fallbackVoiceText, problem);
    let priority = analysis.priority;

    const complaints = readJSON(COMPLAINTS_FILE);
    const audioUrl = body.voiceNote ? saveBase64Audio(body.voiceNote) : null;

    // "confidence" is an evidence-completeness score (how much the citizen supplied), not an AI
    // confidence. Audio only counts if it was actually saved.
    let confidence = 0.5;
    if (fallbackVoiceText) confidence += 0.2;
    if (audioUrl) confidence += 0.2;
    if (req.file) confidence += 0.1;

    // DUPLICATES: earlier unresolved complaints of the same type within 50 m
    const duplicateCount = nearbyOpenComplaints(complaints, problem, lat, lng).length;
    if (duplicateCount >= 3) {
      priority = "High";
      analysis.priority = "High";
    }

    const newComplaint = {
      id: uuidv4(),
      name,
      mobile,
      problem,
      description: submittedDescription,
      address,
      latitude: lat,
      longitude: lng,

      voiceTextEN: submittedEnglishVoice || (!submittedTamilVoice && !legacyTextIsTamil ? legacyVoiceText : ""),
      voiceTextTA: submittedTamilVoice || (!submittedEnglishVoice && legacyTextIsTamil ? legacyVoiceText : ""),

      photoUrl: req.file ? `/uploads/${req.file.filename}` : null,
      audioUrl,

      status: "pending",
      priority,
      analysis,
      confidence: confidence.toFixed(2),
      duplicateCount,
      createdAt: new Date().toISOString(),
    };

    complaints.push(newComplaint);
    writeJSON(COMPLAINTS_FILE, complaints);

    res.status(201).json({ success: true, id: newComplaint.id, code: shortCode(newComplaint.id), priority, analysis });
  } catch (error) {
    console.error(error);
    discardPhoto();
    res.status(500).json({ error: "Server error" });
  }
});

// ADMIN: all complaints (contains names, mobile numbers, audio, photos, so admin only).
// nearbyCount = unresolved same-type complaints within 50 m, including this one; the dashboard uses
// it for the "high alert" badge. It is computed on read so it never goes stale.
app.get("/api/complaints", requireAdmin, (req, res) => {
  const complaints = readJSON(COMPLAINTS_FILE);
  res.set("Cache-Control", "no-store");
  res.json({
    complaints: complaints.map((c) => ({
      ...c,
      nearbyCount: !isOpen(c) ? 0
        : hasCoords(c) ? nearbyOpenComplaints(complaints, c.problem, c.latitude, c.longitude).length : 1,
    })),
  });
});

// CITIZEN: only this mobile number's own complaints, and only the fields the app needs.
// (The old app downloaded every citizen's record and filtered in the browser.)
app.get("/api/complaints/mine", (req, res) => {
  const mobile = String(req.query.mobile || "").trim();
  res.set("Cache-Control", "no-store");
  if (!MOBILE_RE.test(mobile)) {
    res.status(400).json({ error: "Enter a valid 10-digit mobile number." });
    return;
  }

  const mine = readJSON(COMPLAINTS_FILE)
    .filter((c) => c.mobile === mobile)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    .map((c) => ({
      id: c.id,
      code: shortCode(c.id),
      problem: c.problem,
      status: c.status,
      description: c.description || "",
      address: c.address || "",
      createdAt: c.createdAt,
    }));
  res.json({ complaints: mine });
});

// Analyze a complaint description without storing it.
app.post("/api/analyze", (req, res) => {
  const description = String(req.body?.description || "").trim();
  const problem = String(req.body?.problem || "").trim();

  if (!description) {
    res.status(400).json({ error: "A complaint description is required." });
    return;
  }

  if (description.length > 3000) {
    res.status(400).json({ error: "Description must be 3000 characters or fewer." });
    return;
  }

  res.json({ analysis: analyzeComplaint(description, problem) });
});

// Status of ONE complaint, by full ID or by the 8-character reference code shown to the citizen.
// Returns no personal details.
app.get("/api/complaints/:id/status", (req, res) => {
  const key = String(req.params.id || "").trim().toLowerCase();
  const all = readJSON(COMPLAINTS_FILE);
  let matches = [];
  if (UUID_RE.test(key)) matches = all.filter((c) => String(c.id).toLowerCase() === key);
  else if (/^[0-9a-f]{8}$/.test(key)) matches = all.filter((c) => String(c.id).toLowerCase().startsWith(key));

  res.set("Cache-Control", "no-store");
  if (matches.length !== 1) {
    res.status(404).json({ error: "Complaint not found." });
    return;
  }

  const [complaint] = matches;
  const reply = {
    id: complaint.id,
    code: shortCode(complaint.id),
    status: complaint.status,
    problem: complaint.problem,
    createdAt: complaint.createdAt,
  };
  // Resolved complaints also show the citizen the evidence: photos, note and the automated
  // verification outcome. Never the override reason, after-photo GPS, or any personal details.
  if (complaint.status === "resolved" && complaint.resolution) {
    const r = complaint.resolution;
    reply.resolution = {
      resolvedAt: r.resolvedAt || null,
      note: r.note || "",
      beforePhotoUrl: complaint.photoUrl || null,
      afterPhotoUrl: r.afterPhotoUrl || null,
      verificationStatus: r.verification ? r.verification.status : "unknown",
      verificationScore: r.verification ? r.verification.score : null,
    };
  }
  res.json(reply);
});

// RESOLVE (admin): an after photo plus an automated, rule-based evidence check. A low score is not
// a rejection — the admin can override with a reason, and that reason is stored (never shown to
// citizens) so a supervisor can audit the decision.
app.post("/api/complaints/:id/resolve", requireAdmin, upload.single("afterPhoto"), (req, res) => {
  const discardPhoto = () => { if (req.file) fs.unlink(req.file.path, () => {}); };
  try {
    const complaints = readJSON(COMPLAINTS_FILE);
    const index = complaints.findIndex((c) => c.id === req.params.id);
    if (index === -1) {
      discardPhoto();
      res.status(404).json({ error: "Complaint not found." });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: "An after photo is required to resolve a complaint." });
      return;
    }

    const complaint = complaints[index];
    const body = req.body || {};
    const afterLat = Number.parseFloat(body.afterLatitude);
    const afterLng = Number.parseFloat(body.afterLongitude);
    const evidence = {
      afterPhotoUrl: `/uploads/${req.file.filename}`,
      afterLatitude: Number.isFinite(afterLat) ? afterLat : null,
      afterLongitude: Number.isFinite(afterLng) ? afterLng : null,
      capturedAt: new Date().toISOString(),
      imageChangeScore: body.imageChangeScore,
    };
    const verification = verifyResolution(complaint, evidence);

    const overrideReason = String(body.overrideReason || "").trim().slice(0, 500);
    if (verification.status !== "verified" && !overrideReason) {
      discardPhoto();
      res.status(409).json({ error: "The automated evidence check did not pass. Give an override reason to resolve anyway.", verification });
      return;
    }

    complaint.status = "resolved";
    complaint.resolution = {
      resolvedAt: evidence.capturedAt,
      note: String(body.note || "").trim().slice(0, 2000),
      afterPhotoUrl: evidence.afterPhotoUrl,
      afterLatitude: evidence.afterLatitude,
      afterLongitude: evidence.afterLongitude,
      verification,
      overrideReason: overrideReason || null,
    };
    writeJSON(COMPLAINTS_FILE, complaints);
    res.json({ success: true, verification });
  } catch (error) {
    console.error(error);
    discardPhoto();
    res.status(500).json({ error: "Server error" });
  }
});

// REOPEN (admin): a resolved complaint that is not actually fixed goes back to in_progress.
app.post("/api/complaints/:id/reopen", requireAdmin, (req, res) => {
  const complaints = readJSON(COMPLAINTS_FILE);
  const complaint = complaints.find((c) => c.id === req.params.id);
  if (!complaint) {
    res.status(404).json({ error: "Complaint not found." });
    return;
  }
  if (complaint.status !== "resolved") {
    res.status(400).json({ error: "Only a resolved complaint can be reopened." });
    return;
  }
  complaint.status = "in_progress";
  writeJSON(COMPLAINTS_FILE, complaints);
  res.json({ success: true });
});

// STATS (counts only)
app.get("/api/complaints/stats", (req, res) => {
  const c = readJSON(COMPLAINTS_FILE);
  res.json({
    total: c.length,
    pending: c.filter(x => x.status === "pending").length,
    in_progress: c.filter(x => x.status === "in_progress").length,
    resolved: c.filter(x => x.status === "resolved").length,
  });
});

// LOGIN
app.post("/api/admin/login", (req, res) => {
  const key = req.ip || "unknown";
  const record = loginFailures.get(key);
  if (record && record.count >= MAX_FAILURES && record.until > Date.now()) {
    res.status(429).json({ success: false, error: "Too many attempts. Try again later." });
    return;
  }

  const { adminId, password } = req.body || {};
  const admin = typeof adminId === "string"
    ? readJSON(ADMINS_FILE).find((a) => a.adminId === adminId)
    : null;
  const valid = Boolean(admin) && typeof password === "string" && bcrypt.compareSync(password, admin.passwordHash);

  if (!valid) {
    const count = record && record.until > Date.now() ? record.count + 1 : 1;
    loginFailures.set(key, { count, until: Date.now() + LOCK_MS });
    res.status(401).json({ success: false });
    return;
  }

  loginFailures.delete(key);
  const token = randomBytes(32).toString("hex");
  sessions.set(token, { adminId: admin.adminId, expires: Date.now() + SESSION_MS });
  res.json({ success: true, token });
});

app.post("/api/admin/logout", requireAdmin, (req, res) => {
  const match = /^Bearer (\S+)$/.exec(req.get("authorization") || "");
  if (match) sessions.delete(match[1]);
  res.json({ success: true });
});

// STATUS (admin)
app.put("/api/status", requireAdmin, (req, res) => {
  const { id, status } = req.body || {};
  if (status === "resolved") {
    res.status(400).json({ error: "Use the resolve endpoint with an after photo to mark a complaint resolved." });
    return;
  }
  if (!STATUSES.includes(status)) {
    res.status(400).json({ error: "Invalid status." });
    return;
  }

  const complaints = readJSON(COMPLAINTS_FILE);
  if (!complaints.some((c) => c.id === id)) {
    res.status(404).json({ error: "Complaint not found." });
    return;
  }

  writeJSON(COMPLAINTS_FILE, complaints.map((c) => (c.id === id ? { ...c, status } : c)));
  res.json({ success: true });
});

// DELETE (admin)
app.delete("/api/complaint/:id", requireAdmin, (req, res) => {
  const complaints = readJSON(COMPLAINTS_FILE);
  if (!complaints.some((c) => c.id === req.params.id)) {
    res.status(404).json({ error: "Complaint not found." });
    return;
  }

  writeJSON(COMPLAINTS_FILE, complaints.filter((c) => c.id !== req.params.id));
  res.json({ success: true });
});

// Errors always come back as JSON (the front end calls response.json()).
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof multer.MulterError) {
    res.status(err.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({ error: err.message });
    return;
  }
  const status = err.status || err.statusCode;
  if (status && status < 500) {
    res.status(status).json({ error: err.expose ? err.message : "Bad request." });
    return;
  }
  console.error(err);
  res.status(500).json({ error: "Server error" });
});

// START (only when run directly, so tests can import the app)
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`🚀 http://localhost:${PORT}`);
  });
}

module.exports = app;
