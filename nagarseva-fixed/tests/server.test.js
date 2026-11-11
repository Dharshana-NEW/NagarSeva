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
  const missing = await fetch(`${base}/api/status`, { method: "PUT", headers, body: JSON.stringify({ id: "nope", status: "resolved" }) });
  assert.equal(missing.status, 404);

  // 3 earlier open reports -> 4th is escalated to High
  const fourth = await submit(spot);
  assert.equal(fourth.body.priority, "High");

  // resolve all four; a new report there is a fresh problem, not a duplicate
  const list = await (await fetch(`${base}/api/complaints`, { headers })).json();
  for (const c of list.complaints.filter((x) => x.problem === "light")) {
    await fetch(`${base}/api/status`, { method: "PUT", headers, body: JSON.stringify({ id: c.id, status: "resolved" }) });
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
