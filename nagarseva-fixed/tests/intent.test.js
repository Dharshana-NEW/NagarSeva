const test = require("node:test");
const assert = require("node:assert/strict");
const { parseAssistantQuery } = require("../public/query-intent");

const ID = "22b887d1-9a45-40d8-a101-282aabe3326e";

test("an ID wins even when the sentence contains 'how' or 'show'", () => {
  assert.deepEqual(parseAssistantQuery(`How is my complaint ${ID} going?`), { type: "id", id: ID });
  assert.deepEqual(parseAssistantQuery(`show me ${ID}`), { type: "id", id: ID });
});

test("the 8-character reference code works", () => {
  assert.deepEqual(parseAssistantQuery("status of 22B887D1"), { type: "id", id: "22b887d1" });
});

test("status questions without an ID ask for the signed-in citizen's complaints", () => {
  assert.equal(parseAssistantQuery("What is the status of my complaint?").type, "status");
  assert.equal(parseAssistantQuery("என் புகாரின் நிலை என்ன").type, "status");
  assert.equal(parseAssistantQuery("where is my complaint").type, "status");
});

test("help questions get help, 'show' is not read as 'how'", () => {
  assert.equal(parseAssistantQuery("How do I report a complaint?").type, "help");
  assert.equal(parseAssistantQuery("புகார் அளிக்க எப்படி").type, "help");
  assert.equal(parseAssistantQuery("hello").type, "help");
  assert.equal(parseAssistantQuery("").type, "empty");
});
