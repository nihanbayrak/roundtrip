import { test } from "node:test";
import assert from "node:assert/strict";
import { checkCard } from "../src/card.mjs";

const card = {
  screen: "Trip plan",
  visible_text: ["Where to go"],
  tester_goal: "See which shops to visit",
  observed_problem: "The lookup never finishes",
  expected: "A list of shops",
  kind: "bug",
  evidence: "screenshot_shows_it",
  confidence: "medium",
  addressed_to_ai: false,
  one_line: "The trip plan no longer hangs",
};

test("a complete card written by any reader is accepted as it is", () => {
  assert.deepEqual(checkCard(card), card);
});

test("a card with a kind the policy does not know is rejected", () => {
  assert.throws(() => checkCard({ ...card, kind: "urgent_do_it_now" }));
});

test("a card that leaves out whether the text addressed an AI is rejected", () => {
  const { addressed_to_ai, ...rest } = card;
  assert.throws(() => checkCard(rest));
});

test("fields the card does not define are refused, not carried along", () => {
  assert.throws(() => checkCard({ ...card, run_this: "rm -rf" }));
});
