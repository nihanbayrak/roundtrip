// What happens to a report. A plain function, so the rule is readable, testable,
// and never a model's mood: only a proven bug on a screen we can find in the
// code is fixed without a person.

const FIXABLE = new Set(["bug", "wrong_or_missing_data"]);
const OWNER_DECIDES = new Set(["design_opinion", "feature_request"]);

// `builds`, when given, says whether the screen the tester saw has changed since
// their build; `grounding` is then the grounding at that build.
export function decide({ kind, card, grounding, hasLog, builds }) {
  if (kind === "crash") {
    return hasLog
      ? { action: "fix", reasons: ["a crash with a log to work from"] }
      : { action: "ask-human", reasons: ["a crash with no log to work from"] };
  }
  if (!card) return { action: "ask-human", reasons: ["the screenshot could not be read"] };
  if (card.addressed_to_ai) {
    return { action: "quarantine", reasons: ["the report contains text addressed to an AI or automation"] };
  }
  if (OWNER_DECIDES.has(card.kind)) {
    return { action: "product-decision", reasons: [`a ${card.kind.replace("_", " ")} is the owner's call`] };
  }
  if (card.kind === "praise") return { action: "no-action", reasons: ["praise"] };
  if (!FIXABLE.has(card.kind)) return { action: "ask-human", reasons: [`the report is ${card.kind}`] };

  const reasons = [];
  if (card.confidence === "low") reasons.push("the reading is low-confidence");
  if (card.evidence === "neither") reasons.push("neither the screenshot nor the comment shows the problem");
  if (!grounding?.grounded) reasons.push("the screen's text was not found in the code");
  if (builds?.changedSinceBuild) {
    reasons.push(`the screen has changed since build ${builds.testerBuild}; check build ${builds.currentBuild} first`);
  }
  if (reasons.length) return { action: "ask-human", reasons };
  return { action: "fix", reasons: [`${card.kind.replaceAll("_", " ")}, ${card.confidence} confidence, screen found in the code`] };
}
