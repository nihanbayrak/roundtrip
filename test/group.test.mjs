import { test } from "node:test";
import assert from "node:assert/strict";
import { findOriginal, overlap, sameProblem } from "../src/group.mjs";

const report = (id, over = {}) => ({
  id,
  status: "fix",
  createdDate: "2026-09-28T10:00:00Z",
  card: { kind: "bug", visible_text: ["Where to go", "SHOPS NEAR YOU", "Looking up shops around you..."] },
  grounding: { screenFile: "app/shop-plan.tsx" },
  ...over,
});

test("overlap is the share of on-screen strings two readings have in common", () => {
  assert.equal(overlap(["A", "B"], ["a", "b"]), 1);
  assert.equal(overlap(["A", "B", "C"], ["A"]), 1 / 3);
  assert.equal(overlap([], ["A"]), 0);
});

test("same screen file, same kind and mostly the same text is one problem", () => {
  assert.ok(sameProblem(report("a"), report("b")));
});

test("a different screen, a different kind, or little shared text keeps reports apart", () => {
  assert.ok(!sameProblem(report("a"), report("b", { grounding: { screenFile: "app/list.tsx" } })));
  assert.ok(!sameProblem(report("a"), report("b", { card: { kind: "wrong_or_missing_data", visible_text: report("x").card.visible_text } })));
  assert.ok(!sameProblem(report("a"), report("b", { card: { kind: "bug", visible_text: ["Where to go", "Settings", "Account", "Privacy"] } })));
});

test("a screen that was never found in the code is never grouped: there is no evidence it is the same", () => {
  assert.ok(!sameProblem(report("a", { grounding: { screenFile: null } }), report("b", { grounding: { screenFile: null } })));
});

test("a repeat points at the earliest open report, never at another duplicate or a closed one", () => {
  const first = report("first", { createdDate: "2026-09-28T09:00:00Z" });
  const dup = report("dup", { createdDate: "2026-09-28T09:30:00Z", status: "duplicate", duplicateOf: "first" });
  const quarantined = report("q", { createdDate: "2026-09-28T08:00:00Z", status: "quarantine" });
  const later = report("later", { createdDate: "2026-09-29T09:00:00Z" });
  assert.equal(findOriginal(later, [quarantined, dup, first, later]).id, "first");
});

test("a report with nothing like it earlier is its own case", () => {
  assert.equal(findOriginal(report("only"), [report("only")]), null);
});
