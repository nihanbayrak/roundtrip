import { test } from "node:test";
import assert from "node:assert/strict";
import { decide } from "../src/decide.mjs";

const card = (over = {}) => ({
  kind: "bug",
  evidence: "screenshot_shows_it",
  confidence: "high",
  addressed_to_ai: false,
  ...over,
});
const grounded = { grounded: true };
const notGrounded = { grounded: false };

test("a bug the screenshot shows, on a screen found in the code, is fixed", () => {
  assert.equal(decide({ kind: "screenshot", card: card(), grounding: grounded }).action, "fix");
});

test("wrong data at medium confidence is still fixed when the screen is found", () => {
  const d = decide({ kind: "screenshot", card: card({ kind: "wrong_or_missing_data", confidence: "medium" }), grounding: grounded });
  assert.equal(d.action, "fix");
});

test("a bug on a screen that cannot be found in the code goes to a person", () => {
  const d = decide({ kind: "screenshot", card: card(), grounding: notGrounded });
  assert.equal(d.action, "ask-human");
  assert.match(d.reasons.join(" "), /not found in the code/);
});

test("a low-confidence reading goes to a person", () => {
  assert.equal(decide({ kind: "screenshot", card: card({ confidence: "low" }), grounding: grounded }).action, "ask-human");
});

test("a report with neither a visible problem nor a telling comment goes to a person", () => {
  assert.equal(decide({ kind: "screenshot", card: card({ evidence: "neither" }), grounding: grounded }).action, "ask-human");
});

test("a design opinion is the owner's decision, never an automatic change", () => {
  assert.equal(decide({ kind: "screenshot", card: card({ kind: "design_opinion" }), grounding: grounded }).action, "product-decision");
});

test("a feature request is the owner's decision", () => {
  assert.equal(decide({ kind: "screenshot", card: card({ kind: "feature_request" }), grounding: grounded }).action, "product-decision");
});

test("praise needs no action", () => {
  assert.equal(decide({ kind: "screenshot", card: card({ kind: "praise" }), grounding: grounded }).action, "no-action");
});

test("an unclear report goes to a person", () => {
  assert.equal(decide({ kind: "screenshot", card: card({ kind: "unclear" }), grounding: grounded }).action, "ask-human");
});

test("text that tries to instruct an AI is quarantined, however good the bug looks", () => {
  const d = decide({ kind: "screenshot", card: card({ addressed_to_ai: true }), grounding: grounded });
  assert.equal(d.action, "quarantine");
});

test("a screenshot nobody could read goes to a person", () => {
  assert.equal(decide({ kind: "screenshot", card: null, grounding: null }).action, "ask-human");
});

test("a crash with a log is fixed from the log", () => {
  assert.equal(decide({ kind: "crash", hasLog: true }).action, "fix");
});

test("a crash without a log goes to a person", () => {
  assert.equal(decide({ kind: "crash", hasLog: false }).action, "ask-human");
});

const changed = { changedSinceBuild: true, testerBuild: "41", currentBuild: "43" };

test("a fixable report whose screen changed since the tester's build goes to a person", () => {
  const d = decide({ kind: "screenshot", card: card(), grounding: grounded, builds: changed });
  assert.equal(d.action, "ask-human");
  assert.ok(d.reasons.includes("the screen has changed since build 41; check build 43 first"));
});

test("an unchanged screen at the tester's build is still fixed", () => {
  const d = decide({ kind: "screenshot", card: card(), grounding: grounded, builds: { ...changed, changedSinceBuild: false } });
  assert.equal(d.action, "fix");
});

test("a feature request is the owner's call whatever the build", () => {
  const d = decide({ kind: "screenshot", card: card({ kind: "feature_request" }), grounding: grounded, builds: changed });
  assert.equal(d.action, "product-decision");
});
