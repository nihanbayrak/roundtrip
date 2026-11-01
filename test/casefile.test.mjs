import { test } from "node:test";
import assert from "node:assert/strict";
import { renderCase } from "../src/casefile.mjs";

const base = {
  id: "ABC123",
  kind: "screenshot",
  createdDate: "2026-09-28T12:18:02.052Z",
  build: "2",
  device: "iPhone18,1",
  os: "26.7",
  comment: "It doesn’t work",
  card: {
    screen: "Trip plan",
    tester_goal: "See which shops to visit",
    observed_problem: "The shop lookup never finishes",
    expected: "A list of nearby shops",
    kind: "bug",
    evidence: "screenshot_shows_it",
    confidence: "high",
    visible_text: ["Where to go"],
    one_line: "The trip plan no longer hangs while looking up shops",
    addressed_to_ai: false,
  },
  grounding: { grounded: true, found: [{ text: "Where to go", file: "app/shop-plan.tsx", line: 182 }], missing: [] },
  decision: { action: "fix", reasons: ["a bug the screenshot shows"] },
};

test("the tester's own words are quoted exactly", () => {
  assert.match(renderCase(base), /> It doesn’t work/);
});

test("the place in the code the screenshot was matched to is shown", () => {
  assert.match(renderCase(base), /app\/shop-plan\.tsx:182/);
});

test("an open case says plainly that it is not fixed yet", () => {
  assert.match(renderCase(base), /Not fixed yet/);
});

test("a fixed case names the commit and the cause", () => {
  const md = renderCase({ ...base, fix: { commit: "f2ae822", cause: "A stalled request never timed out", build: "5" } });
  assert.match(md, /f2ae822/);
  assert.match(md, /A stalled request never timed out/);
  assert.doesNotMatch(md, /Not fixed yet/);
});

test("the file the screen lives in is named when one stands out", () => {
  const md = renderCase({ ...base, grounding: { ...base.grounding, screenFile: "app/shop-plan.tsx" } });
  assert.match(md, /Screen file: `app\/shop-plan\.tsx`/);
});

test("the device's state and its hints are on the page, marked as hints", () => {
  const page = renderCase({
    id: "S9", kind: "screenshot", createdDate: "2026-09-28T12:18:02Z", build: "2", device: "iPhone18_1", os: "26.7",
    comment: "slow", state: { connectionType: "CELLULAR", batteryPercentage: 11 },
  });
  assert.match(page, /- Device: CELLULAR, battery 11%/);
  assert.match(page, /## Worth knowing about the device/);
  assert.match(page, /Battery at 11%/);
  assert.match(page, /not a diagnosis/);
});

test("a duplicate names the report it repeats", () => {
  const page = renderCase({ id: "S10", kind: "screenshot", createdDate: "2026-09-29T08:00:00Z", duplicateOf: "S9" });
  assert.match(page, /Same problem as: `S9`/);
});
