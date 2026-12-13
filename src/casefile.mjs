import { describe, hints } from "./signals.mjs";

// One readable page per report: what the tester sent, how it was read, what
// was decided and why, and what came of it.

const ACTION = {
  fix: "Fix automatically",
  "ask-human": "Needs a person",
  "product-decision": "Owner's decision",
  "no-action": "No action",
  quarantine: "Quarantined",
};

export function renderCase(c) {
  const out = [];
  const card = c.card;
  out.push(`# ${card?.one_line ?? `TestFlight ${c.kind} report`}`, "");
  out.push(`- Report: \`${c.id}\` (${c.kind})`);
  out.push(`- Sent: ${c.createdDate?.slice(0, 10) ?? "unknown"}, build ${c.build ?? "unknown"}, ${c.device ?? "unknown device"}, iOS ${c.os ?? "unknown"}`);
  if (c.state && describe(c.state)) out.push(`- Device: ${describe(c.state)}`);
  if (c.duplicateOf) out.push(`- Same problem as: \`${c.duplicateOf}\``);
  out.push("", "## What the tester wrote", "");
  out.push(c.comment ? c.comment.split("\n").map((l) => `> ${l}`).join("\n") : "_No comment._");

  if (card) {
    out.push("", "## How it was read", "");
    out.push(`- Screen: ${card.screen}`);
    out.push(`- Trying to: ${card.tester_goal}`);
    out.push(`- What went wrong: ${card.observed_problem}`);
    out.push(`- Expected: ${card.expected}`);
    out.push(`- Kind: ${card.kind.replaceAll("_", " ")} · evidence: ${card.evidence.replaceAll("_", " ")} · confidence: ${card.confidence}`);
  }
  const worth = hints(c.state);
  if (worth.length) {
    out.push("", "## Worth knowing about the device", "", ...worth.map((h) => `- ${h}`), "", "_Hints from the device's state, not a diagnosis._");
  }
  if (c.grounding) {
    out.push("", "## Where it is in the code", "");
    if (c.grounding.screenFile) out.push(`Screen file: \`${c.grounding.screenFile}\``, "");
    if (c.grounding.found.length) for (const f of c.grounding.found) out.push(`- "${f.text}" → \`${f.file}:${f.line}\``);
    else out.push("None of the text on the screenshot was found in the code.");
  }
  if (c.decision) {
    out.push("", "## Decision", "", `**${ACTION[c.decision.action] ?? c.decision.action}** — ${c.decision.reasons.join("; ")}.`);
  }
  out.push("", "## Outcome", "");
  if (c.verification) {
    out.push(`- Verification: ${c.verification.reason} (${c.verification.attempts.length} attempt(s))`);
    for (const a of c.verification.attempts) {
      out.push(`- Attempt ${a.number}, build ${a.build}, commit \`${a.commit}\`: ${a.passed ? "passed" : a.failures.map((f) => f.message).join("; ")}`);
    }
  }
  if (c.fix) {
    out.push(`- Cause: ${c.fix.cause}`);
    out.push(`- Fix: commit \`${c.fix.commit}\`${c.fix.build ? `, first shipped in build ${c.fix.build}` : ""}`);
    if (c.fix.guard) out.push(`- Kept fixed by: ${c.fix.guard}`);
  } else {
    out.push("Not fixed yet.");
  }
  return out.join("\n") + "\n";
}
