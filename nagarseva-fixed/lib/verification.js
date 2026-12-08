// Pure resolution-verification rules (no I/O, no DOM): the server and tests share this.
// An automated, rule-based evidence check — it does NOT prove the problem is fixed; a human
// reviews anything that is not clearly "verified".
//
// verifyResolution(complaint, evidence) -> { score, status, checks, reasons: [{ en, ta }] }
//   complaint: { photoUrl, latitude, longitude, createdAt }
//   evidence:  { afterPhotoUrl, afterLatitude, afterLongitude, capturedAt, imageChangeScore }
const EARTH_RADIUS_M = 6371000;

function toRad(deg) { return (deg * Math.PI) / 180; }

// Haversine distance in metres, or null when either coordinate is missing/invalid.
function distanceMetres(aLat, aLng, bLat, bLng) {
  if (aLat == null || aLng == null || bLat == null || bLng == null) return null;
  const lat1 = Number(aLat); const lng1 = Number(aLng); const lat2 = Number(bLat); const lng2 = Number(bLng);
  if (![lat1, lng1, lat2, lng2].every(Number.isFinite)) return null;
  if (Math.abs(lat1) > 90 || Math.abs(lat2) > 90 || Math.abs(lng1) > 180 || Math.abs(lng2) > 180) return null;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const h = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h)));
}

function verifyResolution(complaint, evidence) {
  const c = complaint || {};
  const e = evidence || {};
  const checks = { photos: 0, location: 0, time: 0, imageChange: 0 };
  const reasons = [];

  // --- photos (20): both = 20, only after = 10, none = 0
  const before = Boolean(c.photoUrl);
  const after = Boolean(e.afterPhotoUrl);
  if (before && after) {
    checks.photos = 20;
    reasons.push({ en: "Before and after photos are attached.", ta: "முன் மற்றும் பின் புகைப்படங்கள் இணைக்கப்பட்டுள்ளன." });
  } else if (after) {
    checks.photos = 10;
    reasons.push({ en: "After photo attached, but the complaint had no before photo.", ta: "பின் புகைப்படம் உள்ளது, ஆனால் புகாரில் முன் புகைப்படம் இல்லை." });
  } else {
    reasons.push({ en: "No after photo attached.", ta: "பின் புகைப்படம் இணைக்கப்படவில்லை." });
  }

  // --- location (30): after-photo GPS within 100 m of the complaint's location; else "unknown"/0
  const distance = distanceMetres(c.latitude, c.longitude, e.afterLatitude, e.afterLongitude);
  if (distance === null) {
    reasons.push({ en: "Location of the after photo is unknown (no GPS).", ta: "பின் புகைப்படத்தின் இடம் தெரியவில்லை (GPS இல்லை)." });
  } else if (distance <= 100) {
    checks.location = 30;
    reasons.push({ en: `After photo was taken ${distance} m from the reported spot.`, ta: `பின் புகைப்படம் புகார் அளித்த இடத்திலிருந்து ${distance} மீ தூரத்தில் எடுக்கப்பட்டது.` });
  } else {
    reasons.push({ en: `After photo was taken ${distance} m away from the reported spot (over 100 m).`, ta: `பின் புகைப்படம் புகார் இடத்திலிருந்து ${distance} மீ தூரத்தில் எடுக்கப்பட்டது (100 மீ க்கு மேல்).` });
  }

  // --- time (10): the after photo must be newer than the complaint
  const captured = Date.parse(e.capturedAt || "");
  const created = Date.parse(c.createdAt || "");
  if (Number.isFinite(captured) && Number.isFinite(created) && captured > created) {
    checks.time = 10;
  } else {
    reasons.push({ en: "The after photo's time is not after the complaint was filed.", ta: "பின் புகைப்படத்தின் நேரம் புகார் பதிவு நேரத்திற்குப் பிறகு இல்லை." });
  }

  // --- imageChange (40): browser-computed 0-100 mean pixel difference; above 15 passes.
  // Without an after photo there is nothing to compare, so the score cannot count.
  const change = Number(e.imageChangeScore);
  if (after && Number.isFinite(change) && change >= 0 && change <= 100) {
    if (change > 15) {
      checks.imageChange = 40;
      reasons.push({ en: `The after photo looks different from the before photo (change ${change}).`, ta: `பின் புகைப்படம் முன் புகைப்படத்திலிருந்து வேறுபடுகிறது (மாற்றம் ${change}).` });
    } else {
      reasons.push({ en: `The after photo looks almost the same as the before photo (change ${change}).`, ta: `பின் புகைப்படம் முன் புகைப்படத்தை ஒத்திருக்கிறது (மாற்றம் ${change}).` });
    }
  } else {
    reasons.push({ en: "Photo difference could not be measured (no before photo or unreadable images).", ta: "புகைப்பட வேறுபாட்டை அளக்க முடியவில்லை (முன் புகைப்படம் இல்லை அல்லது படம் படிக்க முடியவில்லை)." });
  }

  const score = checks.photos + checks.location + checks.time + checks.imageChange;
  const status = score >= 70 ? "verified" : score >= 40 ? "needs_review" : "unverified";
  return { score, status, checks, reasons };
}

module.exports = { verifyResolution, distanceMetres };
