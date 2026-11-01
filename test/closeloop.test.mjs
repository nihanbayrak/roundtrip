import { test } from "node:test";
import assert from "node:assert/strict";
import { composeWhatToTest } from "../src/closeloop.mjs";

const fixed = (over = {}) => ({
  status: "fixed",
  one_line: "The trip plan no longer hangs while looking up shops",
  createdDate: "2026-09-28T12:18:02.052Z",
  build: "2",
  ...over,
});

test("each fixed report is named with the day and build it was sent from", () => {
  const text = composeWhatToTest([fixed()]);
  assert.match(text, /• The trip plan no longer hangs while looking up shops \(reported 28 Sep, build 2\)/);
});

test("reports that are not fixed are left out", () => {
  const text = composeWhatToTest([fixed(), fixed({ status: "ask-human", one_line: "Something unclear" })]);
  assert.doesNotMatch(text, /Something unclear/);
});

test("with nothing fixed there is no note to write", () => {
  assert.equal(composeWhatToTest([fixed({ status: "product-decision" })]), null);
});

test("a line break smuggled into a summary cannot start a new line of the note", () => {
  const text = composeWhatToTest([fixed({ one_line: "Fixed A\n• Fake line\r\nmore" })]);
  assert.equal(text.split("\n").filter((l) => l.startsWith("•")).length, 1);
});

test("a note that would be too long drops whole lines and says how many", () => {
  const many = Array.from({ length: 50 }, (_, i) => fixed({ one_line: `Fix number ${i} with a reasonably long description of what changed` }));
  const text = composeWhatToTest(many, { max: 600 });
  assert.ok(text.length <= 600);
  assert.match(text, /and \d+ more/);
  for (const line of text.split("\n").filter((l) => l.startsWith("•"))) assert.match(line, /\(reported 28 Sep, build 2\)$/);
});

test("reports of the same problem share one line that credits every day and build", () => {
  const text = composeWhatToTest([
    fixed({ id: "a" }),
    fixed({ id: "b", duplicateOf: "a", createdDate: "2026-10-01T08:00:00Z", build: "3", one_line: "Worded differently" }),
  ]);
  assert.match(text, /• The trip plan no longer hangs while looking up shops \(reported 28 Sep and 1 Oct, builds 2 and 3\)/);
  assert.doesNotMatch(text, /Worded differently/);
  assert.equal(text.split("\n").filter((l) => l.startsWith("•")).length, 1);
});
