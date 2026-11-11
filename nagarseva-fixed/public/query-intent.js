// Decides what the citizen is asking the Status & Help assistant. Pure function, no DOM, so it can be
// unit-tested in Node and loaded by the browser as window.NagarSevaIntent.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.NagarSevaIntent = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/i;
  const CODE = /(?<![0-9a-z])[0-9a-f]{8}(?![0-9a-z])/i;

  // Strong status words: the citizen clearly wants the status.
  const STRONG_STATUS = /\b(status|track|tracking|progress|updates?)\b|நிலை|முன்னேற்றம்|ஆனது|ஆச்சு|ஸ்டேட்டஸ்/i;
  // Weak cues: only count when the sentence is not clearly a "how do I..." question.
  const WEAK_STATUS = /\bmy complaints?\b|\bwhere is\b|\bresolved\b|\bpending\b|\blatest\b|என் புகார்/i;
  // \b keeps "show" / "however" from being read as "how".
  const HELP = /\b(help|how|guide)\b|உதவி|எப்படி|வழிகாட்டு/i;

  // Returns { type: "empty" | "id" | "status" | "help", id? }
  //  id     -> a full complaint ID or an 8-character reference code was given
  //  status -> wants the status but gave no ID: answer for the signed-in citizen's latest complaint
  //  help   -> how to use the app (also the fallback for anything unrecognised)
  function parseAssistantQuery(query) {
    const text = String(query || "").trim();
    if (!text) return { type: "empty" };

    // An ID wins over everything else: "how is 22b887d1-... going" used to be answered with help text.
    const uuid = text.match(UUID);
    if (uuid) return { type: "id", id: uuid[0].toLowerCase() };
    const code = text.match(CODE);
    if (code) return { type: "id", id: code[0].toLowerCase() };

    if (STRONG_STATUS.test(text)) return { type: "status" };
    if (HELP.test(text)) return { type: "help" };
    if (WEAK_STATUS.test(text)) return { type: "status" };
    return { type: "help" };
  }

  return { parseAssistantQuery };
});
