import { test } from "node:test";
import assert from "node:assert/strict";
import { assertPublishable, verifyFix } from "../src/verify.mjs";

const COMMIT = "a".repeat(40);
const criteria = [{ id: "sync-finishes", description: "Sync settles after a network error and can be retried", kind: "behavior" }];
const receipt = () => ({
  caseId: "sync-spinner", commit: COMMIT, build: "43",
  buildCheck: { status: "passed", artifact: "ci/build-43.log" },
  acceptance: [{ id: "sync-finishes", method: "test", status: "passed", artifact: "ci/sync-error.txt" }],
  regression: [{ id: "existing-suite", method: "test", status: "passed", artifact: "ci/regression.txt" }],
});
const run = (report = receipt(), extra = {}) => verifyFix({ caseId: "sync-spinner", commit: COMMIT, build: "43", criteria, report, ...extra });

test("a matching rebuilt artifact, behavior check and regression suite permit a fixed note", () => {
  const verification = run();
  assert.equal(verification.accepted, true);
  assert.doesNotThrow(() => assertPublishable([{ id: "sync-spinner", verification, fix: { commit: COMMIT, build: "43" } }], "43"));
});

test("a plausible screenshot cannot replace an executable or human behavior check", () => {
  const report = receipt();
  report.acceptance[0].method = "screenshot";
  assert.equal(run(report).accepted, false);
  assert.throws(() => run(report, { criteria: [{ ...criteria[0], kind: "visual" }] }), /behavior criterion/);
});

test("old-commit, wrong-build and wrong-case evidence cannot verify the current fix", () => {
  for (const [field, value] of [["commit", "b".repeat(40)], ["build", "41"], ["caseId", "different"]]) {
    assert.equal(run({ ...receipt(), [field]: value }).accepted, false, field);
  }
});

test("failed/missing build, skipped regression and duplicate acceptance checks fail closed", () => {
  const reports = [receipt(), receipt(), receipt(), receipt(), receipt()];
  reports[0].buildCheck.status = "failed";
  reports[1].buildCheck.artifact = "";
  reports[2].regression = [];
  reports[3].regression[0].status = "skipped";
  reports[4].acceptance.push({ ...reports[4].acceptance[0] });
  for (const report of reports) assert.equal(run(report).accepted, false);
});

test("an unchanged failure stops on its second occurrence even on a different commit and build", () => {
  const first = receipt();
  first.acceptance[0].status = "failed";
  const a = run(first);
  assert.equal(a.stopped, false);
  const second = { ...first, commit: "b".repeat(40), build: "44" };
  const b = run(second, { commit: second.commit, build: second.build, previous: a.attempts });
  assert.equal(b.stopped, true);
  assert.equal(b.reason, "the same verification failures recurred");
  const refused = run(receipt(), { previous: b.attempts });
  assert.equal(refused.accepted, false);
  assert.equal(refused.attempts.length, 2);
});

test("different failures still exhaust the configured attempt budget", () => {
  const a = receipt();
  a.buildCheck.status = "failed";
  const first = run(a, { maxAttempts: 2 });
  const b = receipt();
  b.regression[0].status = "failed";
  const second = run(b, { maxAttempts: 2, previous: first.attempts });
  assert.equal(second.stopped, true);
  assert.equal(second.reason, "verification attempt budget exhausted");
});

test("criteria cannot be weakened midway through a loop", () => {
  const report = receipt();
  report.acceptance[0].status = "failed";
  const first = run(report);
  assert.throws(() => run(receipt(), {
    previous: first.attempts,
    criteria: [{ ...criteria[0], description: "Only check the spinner screenshot" }],
  }), /criteria changed/);
});

test("a corrected failure can pass within budget; publishing a different build remains blocked", () => {
  const failed = receipt();
  failed.acceptance[0].status = "failed";
  const first = run(failed);
  const verification = run(receipt(), { previous: first.attempts });
  assert.equal(verification.accepted, true);
  const c = { id: "sync-spinner", verification, fix: { commit: COMMIT, build: "43" } };
  assert.throws(() => assertPublishable([c], "44"), /no accepted verification/);
  assert.throws(() => assertPublishable([{ ...c, verification: undefined }], "43"), /no accepted verification/);
});

test("invalid evidence is recorded as a failure, never an accepted fix", () => {
  assert.equal(run(null).accepted, false);
  assert.equal(run({}).accepted, false);
  assert.throws(() => run(receipt(), { maxAttempts: Infinity }), /maxAttempts/);
  assert.throws(() => run(receipt(), { commit: "HEAD" }), /40-character/);
});
