const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "nagarseva-"));
process.env.DATA_DIR = path.join(tmp, "data");
process.env.UPLOADS_DIR = path.join(tmp, "uploads");
process.env.ADMIN_PASSWORD = "test-pass-123";
const app = require("../server");

let server;
let base;
test.before(async () => {
  await new Promise((resolve) => { server = app.listen(0, resolve); });
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => server.close());

const complaintsFile = () => path.join(process.env.DATA_DIR, "complaints.json");

async function submit(fields, extra = (form) => {}) {
  const form = new FormData();
  const defaults = { name: "Asha", mobile: "9876543210", problem: "water", latitude: "11.0917", longitude: "76.8940" };
  for (const [key, value] of Object.entries({ ...defaults, ...fields })) form.append(key, value);
  extra(form);
  const response = await fetch(`${base}/api/complaint`, { method: "POST", body: form });
  return { status: response.status, body: await response.json() };
}

async function adminToken() {
  const response = await fetch(`${base}/api/admin/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ adminId: "admin", password: "test-pass-123" }),
  });
  return (await response.json()).token;
}

test("rejects a bad mobile number, bad problem and missing location", async () => {
  assert.equal((await submit({ mobile: "1324679387" })).status, 400);
  assert.equal((await submit({ problem: "noise" })).status, 400);
  assert.equal((await submit({ latitude: "" })).status, 400);
});

test("stores a Tamil complaint with analysis and a short reference code", async () => {
  const { status, body } = await submit({ description: "சாலையில் தண்ணீர் கசிகிறது." });
  assert.equal(status, 201);
  assert.equal(body.analysis.priority, "Medium");
  assert.match(body.code, /^[0-9A-F]{8}$/);
});

test("admin routes need a login", async () => {
  assert.equal((await fetch(`${base}/api/complaints`)).status, 401);
  assert.equal((await fetch(`${base}/api/status`, { method: "PUT" })).status, 401);
  assert.equal((await fetch(`${base}/api/complaint/x`, { method: "DELETE" })).status, 401);

  const wrong = await fetch(`${base}/api/admin/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ adminId: "admin", password: "nope" }),
  });
  assert.equal(wrong.status, 401);

  const token = await adminToken();
  const list = await fetch(`${base}/api/complaints`, { headers: { Authorization: `Bearer ${token}` } });
  assert.equal(list.status, 200);
  assert.ok((await list.json()).complaints.length >= 1);
});

test("a citizen only sees their own complaints, without other people's data", async () => {
  await submit({ mobile: "9123456780", name: "Other Person", problem: "road", description: "pothole" });
  const response = await fetch(`${base}/api/complaints/mine?mobile=9123456780`);
  const { complaints } = await response.json();
  assert.equal(complaints.length, 1);
  assert.equal(complaints[0].problem, "road");
  assert.equal(complaints[0].mobile, undefined);
  assert.equal(complaints[0].name, undefined);
  assert.equal((await fetch(`${base}/api/complaints/mine?mobile=abc`)).status, 400);
});

test("status lookup works by full ID and by 8-character code, 404 otherwise", async () => {
  const { body } = await submit({ description: "garbage", problem: "garbage" });
  const byId = await (await fetch(`${base}/api/complaints/${body.id}/status`)).json();
  assert.equal(byId.status, "pending");
  assert.equal(byId.name, undefined);
  const byCode = await (await fetch(`${base}/api/complaints/${body.code}/status`)).json();
  assert.equal(byCode.id, body.id);
  assert.equal((await fetch(`${base}/api/complaints/ffffffff/status`)).status, 404);
});

test("status update validates input; resolved complaints stop counting as duplicates", async () => {
  const token = await adminToken();
  const headers = { "Content-Type": "application/json", Authorization: `Bearer ${token}` };
  const spot = { problem: "light", latitude: "11.5", longitude: "77.5", mobile: "9000000001" };

  const first = await submit(spot);
  await submit(spot);
  await submit(spot);
  const bad = await fetch(`${base}/api/status`, { method: "PUT", headers, body: JSON.stringify({ id: first.body.id, status: "done" }) });
  assert.equal(bad.status, 400);
  const missing = await fetch(`${base}/api/status`, { method: "PUT", headers, body: JSON.stringify({ id: "nope", status: "pending" }) });
  assert.equal(missing.status, 404);
  // "resolved" must go through the resolve endpoint (it needs after-photo evidence), not this route.
  const resolvedViaStatus = await fetch(`${base}/api/status`, { method: "PUT", headers, body: JSON.stringify({ id: first.body.id, status: "resolved" }) });
  assert.equal(resolvedViaStatus.status, 400);

  // 3 earlier open reports -> 4th is escalated to High
  const fourth = await submit(spot);
  assert.equal(fourth.body.priority, "High");

  // resolve all four (through the resolve endpoint: it needs an after photo); a new report there is
  // a fresh problem, not a duplicate
  const list = await (await fetch(`${base}/api/complaints`, { headers })).json();
  for (const c of list.complaints.filter((x) => x.problem === "light")) {
    const form = new FormData();
    form.append("note", "bulk resolve for duplicate test");
    form.append("afterPhoto", new Blob([JPEG_BYTES], { type: "image/jpeg" }), "after.jpg");
    form.append("afterLatitude", String(c.latitude));
    form.append("afterLongitude", String(c.longitude));
    form.append("imageChangeScore", "80");
    const resolved = await fetch(`${base}/api/complaints/${c.id}/resolve`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form });
    assert.equal(resolved.status, 200, "resolve endpoint accepts valid evidence");
  }
  const fresh = await submit(spot);
  assert.equal(fresh.body.priority, "Low");
});

test("a recorded voice note is saved with a clean .webm extension", async () => {
  const audio = "data:audio/webm;codecs=opus;base64," + Buffer.from("fake-audio").toString("base64");
  const { status, body } = await submit({ voiceNote: audio, description: "x" });
  assert.equal(status, 201);
  const token = await adminToken();
  const list = await (await fetch(`${base}/api/complaints`, { headers: { Authorization: `Bearer ${token}` } })).json();
  const saved = list.complaints.find((c) => c.id === body.id);
  assert.match(saved.audioUrl, /^\/uploads\/[0-9a-f-]{36}\.webm$/);
  assert.equal(saved.confidence, "0.70"); // 0.5 base + 0.2 for the saved audio
});

test("a long (>1 MB) voice note is accepted", async () => {
  const audio = "data:audio/webm;codecs=opus;base64," + Buffer.alloc(2 * 1024 * 1024, 1).toString("base64");
  assert.equal((await submit({ voiceNote: audio })).status, 201);
});

test("only image files are accepted as a photo", async () => {
  const bad = await submit({}, (form) => form.append("photo", new Blob(["<script>alert(1)</script>"], { type: "text/html" }), "x.html"));
  assert.equal(bad.status, 400);
  const good = await submit({}, (form) => form.append("photo", new Blob([Buffer.from([0xff, 0xd8, 0xff])], { type: "image/jpeg" }), "x.jpg"));
  assert.equal(good.status, 201);
});

test("a corrupt data file is never overwritten with a single new complaint", async () => {
  const original = fs.readFileSync(complaintsFile(), "utf8");
  fs.writeFileSync(complaintsFile(), original.slice(0, -5)); // truncated JSON
  const result = await submit({});
  assert.equal(result.status, 500);
  assert.equal(fs.readFileSync(complaintsFile(), "utf8"), original.slice(0, -5));
  fs.writeFileSync(complaintsFile(), original);
});

// ---------------------------------------------------------------- Module 5: resolve / verify / evidence
// A tiny valid JPEG (3 bytes of magic) is enough for multer's mimetype filter.
const JPEG_BYTES = Buffer.from([0xff, 0xd8, 0xff]);

function resolveForm(overrides = {}) {
  const form = new FormData();
  const values = {
    note: "Filled the pothole",
    afterLatitude: "11.0918",
    afterLongitude: "76.8941",
    imageChangeScore: "80",
    overrideReason: "",
    ...overrides,
  };
  for (const [key, value] of Object.entries(values)) if (value !== "") form.append(key, value);
  form.append("afterPhoto", new Blob([JPEG_BYTES], { type: "image/jpeg" }), "after.jpg");
  return form;
}

async function resolveComplaint(id, overrides = {}, withPhoto = true) {
  const token = await adminToken();
  const form = withPhoto ? resolveForm(overrides) : new FormData();
  if (!withPhoto) for (const [key, value] of Object.entries(overrides)) form.append(key, value);
  const response = await fetch(`${base}/api/complaints/${id}/resolve`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  return { status: response.status, body: await response.json().catch(() => ({})) };
}

test("resolve requires admin login and an existing complaint", async () => {
  const noAuth = await fetch(`${base}/api/complaints/whatever/resolve`, { method: "POST", body: resolveForm() });
  assert.equal(noAuth.status, 401);

  const token = await adminToken();
  const missing = await fetch(`${base}/api/complaints/00000000-0000-4000-8000-000000000000/resolve`, {
    method: "POST", headers: { Authorization: `Bearer ${token}` }, body: resolveForm(),
  });
  assert.equal(missing.status, 404);
});

test("resolve rejects a missing or non-image after photo", async () => {
  const { body: complaint } = await submit({ description: "resolve photo test" });

  const noPhoto = await resolveComplaint(complaint.id, {}, false);
  assert.equal(noPhoto.status, 400);

  const token = await adminToken();
  const form = new FormData();
  form.append("afterPhoto", new Blob(["<script>x</script>"], { type: "text/html" }), "x.html");
  const notImage = await fetch(`${base}/api/complaints/${complaint.id}/resolve`, {
    method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form,
  });
  assert.equal(notImage.status, 400);
});

test("resolve with strong evidence marks the complaint resolved and stores verification", async () => {
  const { body: complaint } = await submit({ description: "resolve happy path", photo: undefined });
  // Attach a before photo by submitting a fresh complaint with one.
  const withPhoto = await submit({ description: "resolve with before photo" }, (form) =>
    form.append("photo", new Blob([JPEG_BYTES], { type: "image/jpeg" }), "before.jpg"));

  const result = await resolveComplaint(withPhoto.body.id, {
    afterLatitude: "11.0917",
    afterLongitude: "76.8940",
    imageChangeScore: "80",
  });
  assert.equal(result.status, 200);
  assert.equal(result.body.verification.status, "verified");
  assert.equal(result.body.verification.score, 100);

  const list = await (await fetch(`${base}/api/complaints`, { headers: { Authorization: `Bearer ${await adminToken()}` } })).json();
  const saved = list.complaints.find((c) => c.id === withPhoto.body.id);
  assert.equal(saved.status, "resolved");
  assert.equal(saved.resolution.verification.status, "verified");
  assert.match(saved.resolution.afterPhotoUrl, /^\/uploads\/[0-9a-f-]{36}\.jpg$/);
  assert.equal(saved.resolution.note, "Filled the pothole");
  assert.equal(complaint.id !== withPhoto.body.id, true);
});

test("resolve with weak evidence returns 409 with the verification, and does not resolve", async () => {
  const withPhoto = await submit({ description: "resolve weak evidence" }, (form) =>
    form.append("photo", new Blob([JPEG_BYTES], { type: "image/jpeg" }), "before.jpg"));

  // No GPS (unknown location) + low image change -> far below the verified threshold.
  const result = await resolveComplaint(withPhoto.body.id, {
    afterLatitude: "", afterLongitude: "", imageChangeScore: "5",
  });
  assert.equal(result.status, 409);
  assert.ok(result.body.verification, "the 409 body carries the verification result");
  assert.notEqual(result.body.verification.status, "verified");

  const list = await (await fetch(`${base}/api/complaints`, { headers: { Authorization: `Bearer ${await adminToken()}` } })).json();
  const saved = list.complaints.find((c) => c.id === withPhoto.body.id);
  assert.equal(saved.status, "pending", "the complaint is NOT resolved");
  assert.equal(saved.resolution, undefined);
});

test("resolve with weak evidence and an override reason resolves, and stores the reason", async () => {
  const withPhoto = await submit({ description: "resolve override" }, (form) =>
    form.append("photo", new Blob([JPEG_BYTES], { type: "image/jpeg" }), "before.jpg"));

  const result = await resolveComplaint(withPhoto.body.id, {
    afterLatitude: "", afterLongitude: "", imageChangeScore: "5",
    overrideReason: "Photo taken from the road, GPS unavailable at the spot",
  });
  assert.equal(result.status, 200);

  const list = await (await fetch(`${base}/api/complaints`, { headers: { Authorization: `Bearer ${await adminToken()}` } })).json();
  const saved = list.complaints.find((c) => c.id === withPhoto.body.id);
  assert.equal(saved.status, "resolved");
  assert.match(String(saved.resolution.overrideReason), /road/);
});

test("citizen status of a resolved complaint shows the evidence but never private fields", async () => {
  const response = await (await fetch(`${base}/api/complaints`, { headers: { Authorization: `Bearer ${await adminToken()}` } })).json();
  const resolved = response.complaints.find((c) => c.status === "resolved");
  assert.ok(resolved, "at least one complaint was resolved by the earlier tests");

  const status = await (await fetch(`${base}/api/complaints/${resolved.id}/status`)).json();
  assert.equal(status.status, "resolved");
  assert.ok(status.resolution, "resolution object is present");
  assert.equal(status.resolution.verificationStatus, "verified");
  assert.equal(typeof status.resolution.verificationScore, "number");
  assert.ok(status.resolution.afterPhotoUrl);
  assert.equal(status.resolution.overrideReason, undefined, "override reason is not public");
  assert.equal(status.resolution.afterLatitude, undefined, "after GPS is not public");
  assert.equal(status.resolution.afterLongitude, undefined, "after GPS is not public");
  assert.equal(status.name, undefined);
  assert.equal(status.mobile, undefined);
});

test("reopen moves a resolved complaint back to in_progress and rejects other statuses", async () => {
  const list = await (await fetch(`${base}/api/complaints`, { headers: { Authorization: `Bearer ${await adminToken()}` } })).json();
  const resolved = list.complaints.find((c) => c.status === "resolved");
  assert.ok(resolved, "a resolved complaint exists");

  const token = await adminToken();
  const reopened = await fetch(`${base}/api/complaints/${resolved.id}/reopen`, {
    method: "POST", headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(reopened.status, 200);

  const after = await (await fetch(`${base}/api/complaints`, { headers: { Authorization: `Bearer ${token}` } })).json();
  assert.equal(after.complaints.find((c) => c.id === resolved.id).status, "in_progress");

  // Reopening an open complaint is a 400.
  const again = await fetch(`${base}/api/complaints/${resolved.id}/reopen`, {
    method: "POST", headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(again.status, 400);
});
