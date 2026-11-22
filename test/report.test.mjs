import { test } from "node:test";
import assert from "node:assert/strict";
import { renderReport } from "../src/report.mjs";

const card = {
  screen: "Your pantry", visible_text: ["Your pantry"], tester_goal: "See the pantry.",
  observed_problem: "Spinner forever.", expected: "Items.", kind: "bug",
  evidence: "screenshot_shows_it", confidence: "high", addressed_to_ai: false, one_line: "It syncs.",
};
const entry = (over = {}) => ({
  title: "A case", fictional: true, comment: "stuck", card,
  grounding: { grounded: true, screenFile: "app/pantry.tsx" },
  decision: { action: "fix", reasons: ["bug, high confidence, screen found in the code"] },
  sourceLines: [{ file: "app/pantry.tsx", line: 9, text: '<Header title="Your pantry" />' }],
  screenshotDataUri: "data:image/png;base64,AAAA", imageSize: { w: 1179, h: 2556 },
  boxes: [{ text: "Your pantry", x: 60, y: 255, w: 500, h: 90 }],
  caseFile: "# A case\n\n> stuck",
  ...over,
});

test("one section per case, with the decision in plain words", () => {
  const html = renderReport([
    entry(),
    entry({ decision: { action: "product-decision", reasons: ["a feature request is the owner's call"] } }),
    entry({ decision: { action: "ask-human", reasons: ["the screen has changed since build 41; check build 43 first"] } }),
  ]);
  assert.equal(html.match(/<section/g).length, 3);
  for (const label of ["Fix automatically", "Owner's decision", "Needs a person"]) assert.ok(html.includes(label), label);
});

test("a tester's text cannot inject markup", () => {
  const html = renderReport([entry({ comment: '<script>alert(1)</script>"' })]);
  assert.ok(!html.includes("<script>alert"));
  assert.ok(html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
});

test("the page makes no outside request", () => {
  assert.doesNotMatch(renderReport([entry()]), /(src|href)=["']https?:/);
});

test("boxes are placed as percentages of the screenshot", () => {
  const html = renderReport([entry()]);
  assert.ok(html.includes(`left:${(60 / 1179 * 100).toFixed(2)}%`));
  assert.ok(html.includes(`top:${(255 / 2556 * 100).toFixed(2)}%`));
});

test("the real case file sits in a collapsible panel", () => {
  assert.match(renderReport([entry()]), /<details[^>]*>[\s\S]*# A case[\s\S]*<\/details>/);
});

test("a case without boxes, screenshot or builds still renders", () => {
  const html = renderReport([entry({ boxes: undefined, screenshotDataUri: undefined, imageSize: undefined })]);
  assert.equal(html.match(/<section/g).length, 1);
});

test("a build comparison and its diff are shown", () => {
  const html = renderReport([entry({ builds: { testerBuild: "41", currentBuild: "43", changedSinceBuild: true }, buildDiff: "-  <Banner>Couldn't read</Banner>" })]);
  assert.ok(html.includes("build 41"));
  assert.ok(html.includes("changed before build 43"));
  assert.ok(html.includes("&lt;Banner&gt;"));
});
