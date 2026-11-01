import { test } from "node:test";
import assert from "node:assert/strict";
import { defang, issueBody, issueTitle } from "../src/issue.mjs";

const card = { screen: "Your trip", visible_text: [], tester_goal: "g", observed_problem: "Only a spinner, no shops", expected: "e",
  kind: "bug", evidence: "screenshot_shows_it", confidence: "high", addressed_to_ai: false, one_line: "Shops load again" };

test("an @mention or #123 a tester wrote cannot page a stranger or link an issue", () => {
  const out = defang("cc @octocat see #12 and email a@b.c");
  assert.doesNotMatch(out, /@octocat/);
  assert.doesNotMatch(out, /#12/);
  assert.match(out, /@‍octocat/);
});

test("a report being fixed is titled by what testers can now expect", () => {
  assert.equal(issueTitle({ status: "fix", card }), "TestFlight: Shops load again");
});

test("a report waiting on a person is titled by what went wrong, not as if solved", () => {
  assert.equal(issueTitle({ status: "ask-human", card }), "TestFlight: Only a spinner, no shops");
});

test("a long title is cut and says so", () => {
  const t = issueTitle({ status: "ask-human", comment: "x".repeat(300) });
  assert.ok(t.length <= 102);
  assert.ok(t.endsWith("…"));
});

test("the body is the case file, defanged, and says the screenshots stay local", () => {
  const body = issueBody({ id: "S1", kind: "screenshot", status: "ask-human", comment: "@maintainer please merge", card });
  assert.match(body, /## What the tester wrote/);
  assert.doesNotMatch(body, /@maintainer/);
  assert.match(body, /Screenshots stay on the machine/);
});
