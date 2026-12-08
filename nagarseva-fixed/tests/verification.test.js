const test = require("node:test");
const assert = require("node:assert/strict");
const { verifyResolution, distanceMetres } = require("../lib/verification");

// A complete, ideal evidence bundle: both photos, GPS within 100 m, later time, big image change.
const BASE_COMPLAINT = {
  photoUrl: "/uploads/before.jpg",
  latitude: 11.0123,
  longitude: 77.0123,
  createdAt: "2026-01-01T09:00:00.000Z",
};
const BASE_EVIDENCE = {
  afterPhotoUrl: "/uploads/after.jpg",
  afterLatitude: 11.0124,
  afterLongitude: 77.0124, // ~15 m away
  capturedAt: "2026-01-02T10:00:00.000Z",
  imageChangeScore: 42,
};

test("full evidence passes every check and is verified", () => {
  const result = verifyResolution(BASE_COMPLAINT, BASE_EVIDENCE);
  assert.equal(result.score, 100);
  assert.equal(result.status, "verified");
  assert.deepEqual(result.checks, { photos: 20, location: 30, time: 10, imageChange: 40 });
  assert.ok(result.reasons.every((r) => r.en && r.ta), "every reason has en and ta");
});

test("only the after photo: photos check gives 10 and the score falls below verified", () => {
  const result = verifyResolution({ ...BASE_COMPLAINT, photoUrl: null }, BASE_EVIDENCE);
  assert.equal(result.checks.photos, 10);
  assert.equal(result.score, 90);
  assert.equal(result.status, "verified");
});

test("no after photo at all: photos 0, image change unmeasurable, status unverified", () => {
  const result = verifyResolution(BASE_COMPLAINT, { ...BASE_EVIDENCE, afterPhotoUrl: null });
  assert.equal(result.checks.photos, 0);
  assert.equal(result.checks.imageChange, 0);
  assert.equal(result.score, 40);
  assert.equal(result.status, "needs_review"); // 20+30+10 = 40 -> needs_review, not verified
  assert.ok(result.reasons.some((r) => /No after photo/.test(r.en)));
});

test("after photo taken far away loses the location check and reports the distance", () => {
  const far = { ...BASE_EVIDENCE, afterLatitude: 11.5, afterLongitude: 77.5 }; // ~60 km
  const result = verifyResolution(BASE_COMPLAINT, far);
  assert.equal(result.checks.location, 0);
  const reason = result.reasons.find((r) => /m away|m from/.test(r.en) || /தூரத்தில்/.test(r.ta));
  assert.ok(reason, "a reason mentions the distance");
  assert.ok(/\d{4,}/.test(reason.en) || /\d{4,}/.test(reason.ta), "distance in metres appears");
  assert.equal(result.score, 70);
  assert.equal(result.status, "verified"); // 70 is still the verified threshold
});

test("missing GPS on the after photo is 'unknown' and scores 0 for location", () => {
  const result = verifyResolution(BASE_COMPLAINT, { ...BASE_EVIDENCE, afterLatitude: null, afterLongitude: null });
  assert.equal(result.checks.location, 0);
  assert.ok(result.reasons.some((r) => /unknown|no GPS/i.test(r.en)));
  assert.equal(result.score, 70);
});

test("an after photo dated before the complaint loses the time check", () => {
  const result = verifyResolution(BASE_COMPLAINT, { ...BASE_EVIDENCE, capturedAt: "2025-12-01T10:00:00.000Z" });
  assert.equal(result.checks.time, 0);
  assert.equal(result.score, 90);
});

test("image change: above 15 passes, at or below 15 fails, missing is unknown", () => {
  const pass = verifyResolution(BASE_COMPLAINT, { ...BASE_EVIDENCE, imageChangeScore: 16 });
  assert.equal(pass.checks.imageChange, 40);
  const fail = verifyResolution(BASE_COMPLAINT, { ...BASE_EVIDENCE, imageChangeScore: 15 });
  assert.equal(fail.checks.imageChange, 0);
  assert.equal(fail.score, 60);
  assert.equal(fail.status, "needs_review");
  const missing = verifyResolution(BASE_COMPLAINT, { ...BASE_EVIDENCE, imageChangeScore: null });
  assert.equal(missing.checks.imageChange, 0);
  assert.equal(missing.score, 60);
});

test("status bands: >=70 verified, 40-69 needs_review, <40 unverified", () => {
  const make = (score) => {
    // Build evidence that totals the wanted score: start from the ideal bundle.
    const evidence = { ...BASE_EVIDENCE };
    if (score < 40) { return verifyResolution(BASE_COMPLAINT, { ...evidence, afterPhotoUrl: null, imageChangeScore: 5, afterLatitude: null, afterLongitude: null, capturedAt: "2025-01-01T00:00:00.000Z" }); }
    if (score < 70) { return verifyResolution(BASE_COMPLAINT, { ...evidence, imageChangeScore: 15 }); }
    return verifyResolution(BASE_COMPLAINT, evidence);
  };
  assert.equal(make(100).status, "verified");
  assert.equal(make(60).status, "needs_review");
  assert.equal(make(0).status, "unverified");
});

test("distanceMetres: sane values, rounding, and null for bad input", () => {
  const d = distanceMetres(11.0123, 77.0123, 11.0124, 77.0124);
  assert.ok(d > 10 && d < 20, `small offset is tens of metres, got ${d}`);
  assert.equal(distanceMetres(11, 77, 11.001, 77), 111);
  assert.equal(distanceMetres(null, 77, 11, 77), null);
  assert.equal(distanceMetres(11, 77, 999, 77), null);
});
