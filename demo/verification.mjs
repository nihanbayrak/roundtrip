// Synthetic adapter receipts only. No app is repaired, built or uploaded.
import { verifyFix } from "../src/verify.mjs";

const criteria = [{ id: "sync-finishes", description: "A network error settles the spinner and permits retry", kind: "behavior" }];
const options = { caseId: "sync-spinner", commit: "a".repeat(40), build: "synthetic-43", criteria };
const report = {
  caseId: options.caseId, commit: options.commit, build: options.build,
  buildCheck: { status: "passed", artifact: "synthetic/build.log" },
  acceptance: [{ id: "sync-finishes", method: "test", status: "passed", artifact: "synthetic/behavior.txt" }],
  regression: [{ id: "existing-suite", method: "test", status: "passed", artifact: "synthetic/regression.txt" }],
};
const firstReport = structuredClone(report);
firstReport.acceptance[0].method = "screenshot";
const first = verifyFix({ ...options, report: firstReport });
const corrected = verifyFix({ ...options, report, previous: first.attempts });
const repeated = verifyFix({ ...options, report: firstReport, previous: first.attempts });
console.log(JSON.stringify({
  mode: "offline synthetic receipts; no actual build or device run",
  screenshotOnly: { accepted: first.accepted, reason: first.reason },
  correctedBehaviorEvidence: { accepted: corrected.accepted, attempts: corrected.attempts.length },
  repeatedFailure: { stopped: repeated.stopped, reason: repeated.reason },
}, null, 2));
