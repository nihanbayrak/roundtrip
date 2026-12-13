// A local gate between a proposed fix and a recorded/published fix. The checks
// must come from a trusted runner or reviewer, never the screenshot reader.
// This validates attestations; it cannot prove that their producer is honest.
import { createHash } from "node:crypto";

const digest = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const text = (value) => typeof value === "string" && value.trim().length > 0;
const SHA = /^[0-9a-f]{40}$/i;

export function checkCriteria(criteria) {
  if (!Array.isArray(criteria) || !criteria.length) throw new Error("At least one acceptance criterion is required.");
  const ids = new Set();
  for (const c of criteria) {
    if (!c || !text(c.id) || !/^[a-z0-9][a-z0-9._-]{0,79}$/i.test(c.id) || ids.has(c.id) ||
        !text(c.description) || !["behavior", "visual"].includes(c.kind)) {
      throw new Error("Criteria need unique ids, descriptions and a behavior or visual kind.");
    }
    ids.add(c.id);
  }
  if (!criteria.some((c) => c.kind === "behavior")) {
    throw new Error("A screenshot alone cannot establish a fix: require a behavior criterion.");
  }
  return criteria.map(({ id, description, kind }) => ({ id, description, kind })).sort((a, b) => a.id.localeCompare(b.id));
}

/** Record one verification attempt. No commands, network, builds or uploads. */
export function verifyFix({ caseId, commit, build, criteria, report, previous = [], maxAttempts = 3 }) {
  if (!text(caseId) || !SHA.test(commit ?? "") || !text(build)) {
    throw new Error("Verification needs a case id, full 40-character commit hash and build id.");
  }
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 10) {
    throw new Error("maxAttempts must be an integer from 1 to 10.");
  }
  const required = checkCriteria(criteria);
  const criteriaDigest = digest(required);
  if (previous.some((a) => a.criteriaDigest !== criteriaDigest)) {
    throw new Error("Acceptance criteria changed during a repair loop; a person must review a new loop.");
  }
  if (previous.length >= maxAttempts || previous.at(-1)?.stopped) {
    return { accepted: false, stopped: true, reason: "verification already stopped", criteria: required, attempts: previous };
  }

  const failures = [];
  const fail = (code, message) => failures.push({ code, message });
  if (report?.caseId !== caseId) fail("binding:case", "evidence belongs to a different or unknown case");
  if (report?.commit !== commit) fail("binding:commit", "evidence was not collected for this exact commit");
  if (report?.build !== build) fail("binding:build", "evidence was not collected for this exact build");
  if (report?.buildCheck?.status !== "passed" || !text(report?.buildCheck?.artifact)) {
    fail("build", "a successful build with an evidence artifact is required");
  }

  const checks = Array.isArray(report?.acceptance) ? report.acceptance : [];
  const known = new Set(required.map((c) => c.id));
  if (checks.some((c) => !known.has(c?.id))) fail("acceptance:unknown", "evidence contains an unknown acceptance criterion");
  for (const criterion of required) {
    const matches = checks.filter((c) => c?.id === criterion.id);
    const c = matches[0];
    const methods = criterion.kind === "behavior" ? ["test", "manual"] : ["test", "manual", "screenshot"];
    if (matches.length !== 1 || c.status !== "passed" || !methods.includes(c.method) || !text(c.artifact)) {
      fail(`acceptance:${criterion.id}`, `${criterion.id} needs one passing ${criterion.kind} check and an evidence artifact`);
    }
  }

  const regression = Array.isArray(report?.regression) ? report.regression : [];
  if (!regression.length) fail("regression:missing", "regression checks are required");
  const regressionIds = new Set();
  for (const c of regression) {
    if (!text(c?.id) || regressionIds.has(c.id) || c.status !== "passed" || c.method !== "test" || !text(c.artifact)) {
      fail(`regression:${text(c?.id) ? c.id : "invalid"}`, "every regression check must be a passing test with an evidence artifact");
    }
    regressionIds.add(c?.id);
  }

  const passed = failures.length === 0;
  // Ignore commit/build ids and prose: the same failing check on a new build is
  // still the same failure, not evidence that an unbounded retry is productive.
  const fingerprint = passed ? null : digest([...new Set(failures.map((f) => f.code))].sort());
  const repeated = !passed && previous.some((a) => a.fingerprint === fingerprint);
  const stopped = !passed && (repeated || previous.length + 1 >= maxAttempts);
  const reason = passed ? "acceptance, regression and build checks passed" :
    repeated ? "the same verification failures recurred" :
    stopped ? "verification attempt budget exhausted" : "verification failed; another attempt is allowed";
  const attempt = {
    number: previous.length + 1, commit, build, criteriaDigest, passed, stopped,
    fingerprint, failures,
    // Keep references for a reviewer, not arbitrary fields supplied by a reader.
    evidence: {
      build: report?.buildCheck?.artifact ?? null,
      acceptance: checks.map((c) => ({ id: c?.id, method: c?.method, status: c?.status, artifact: c?.artifact })),
      regression: regression.map((c) => ({ id: c?.id, method: c?.method, status: c?.status, artifact: c?.artifact })),
    },
  };
  return { accepted: passed, stopped, reason, criteria: required, attempts: [...previous, attempt] };
}

/** The note must describe the verified build, including each duplicate's fix. */
export function assertPublishable(cases, build) {
  for (const c of cases) {
    const last = c.verification?.attempts?.at(-1);
    if (!c.verification?.accepted || !last?.passed || last.stopped ||
        last.commit !== c.fix?.commit || last.build !== build || c.fix?.build !== build) {
      throw new Error(`${c.id}: no accepted verification for build ${build}; record evidence before publishing a fixed note.`);
    }
  }
}
