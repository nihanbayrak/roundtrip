import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const BIN = fileURLToPath(new URL("../bin/roundtrip.mjs", import.meta.url));
const COMMIT = "a".repeat(40);
const json = (path, value) => writeFileSync(path, JSON.stringify(value));

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "roundtrip-verification-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const caseDir = join(dir, ".roundtrip", "spinner");
  mkdirSync(caseDir, { recursive: true });
  const caseFile = join(caseDir, "case.json");
  json(caseFile, { id: "spinner", kind: "screenshot", status: "fix", decision: { action: "fix", reasons: ["located bug"] },
    build: "41", createdDate: "2026-12-13T10:00:00Z", card: { one_line: "Sync settles after network errors" } });
  json(join(dir, "roundtrip.config.json"), { bundleId: "com.example.synthetic", credentials: join(dir, "NO-APPLE-KEY.json") });
  json(join(dir, "criteria.json"), [{ id: "sync", description: "Network error settles and allows retry", kind: "behavior" }]);
  const report = { caseId: "spinner", commit: COMMIT, build: "43",
    buildCheck: { status: "passed", artifact: "synthetic/build.log" },
    acceptance: [{ id: "sync", method: "test", status: "passed", artifact: "synthetic/sync.log" }],
    regression: [{ id: "suite", method: "test", status: "passed", artifact: "synthetic/suite.log" }] };
  const evidenceFile = join(dir, "evidence.json");
  json(evidenceFile, report);
  return {
    report, evidenceFile, caseFile,
    load: () => JSON.parse(readFileSync(caseFile, "utf8")),
    invoke: (...args) => {
      try { return { code: 0, output: execFileSync(process.execPath, [BIN, ...args], { cwd: dir, encoding: "utf8", stdio: "pipe" }) }; }
      catch (e) { return { code: e.status, output: e.stderr.toString() }; }
    },
    fixArgs: ["fixed", "spinner", "--commit", COMMIT, "--cause", "missing finally", "--build", "43", "--criteria", "criteria.json", "--evidence", "evidence.json"],
  };
}

test("CLI records only accepted evidence, and re-recording the same fix is idempotent", (t) => {
  const f = fixture(t);
  assert.equal(f.invoke(...f.fixArgs).code, 0);
  assert.equal(f.load().status, "fixed");
  assert.equal(f.load().verification.attempts.length, 1);
  assert.equal(f.invoke(...f.fixArgs).code, 0);
  assert.equal(f.load().verification.attempts.length, 1);
});

test("CLI persists failed attempts and asks a person when the same failure recurs", (t) => {
  const f = fixture(t);
  f.report.acceptance[0].method = "screenshot";
  json(f.evidenceFile, f.report);
  assert.equal(f.invoke(...f.fixArgs).code, 1);
  assert.equal(f.load().status, "fix");
  assert.equal(f.load().fix, undefined);
  assert.equal(f.invoke(...f.fixArgs).code, 1);
  assert.equal(f.load().status, "ask-human");
  assert.equal(f.load().decision.action, "ask-human");
  assert.match(f.load().decision.reasons[0], /same verification failures/);
  assert.equal(f.load().triageDecision.action, "fix");
  assert.equal(f.load().verification.attempts.length, 2);
  json(f.evidenceFile, { ...f.report, acceptance: [{ ...f.report.acceptance[0], method: "test" }] });
  assert.equal(f.invoke(...f.fixArgs).code, 1);
  assert.equal(f.load().verification.attempts.length, 2);
});

test("CLI cannot turn a feature request into a fixed bug using a passing receipt", (t) => {
  const f = fixture(t);
  json(f.caseFile, { ...f.load(), status: "product-decision", decision: { action: "product-decision", reasons: ["owner decides"] } });
  assert.equal(f.invoke(...f.fixArgs).code, 1);
  assert.equal(f.load().status, "product-decision");
  assert.equal(f.load().verification, undefined);
});

test("publishing a different build is refused before credentials or Apple are accessed", (t) => {
  const f = fixture(t);
  assert.equal(f.invoke(...f.fixArgs).code, 0);
  const result = f.invoke("note", "--build", "44", "--write");
  assert.equal(result.code, 1);
  assert.match(result.output, /no accepted verification for build 44/);
  assert.equal(f.load().announcedIn, undefined);
});

test("legacy fixed records stay previewable but need evidence before publication", (t) => {
  const f = fixture(t);
  json(f.caseFile, { ...f.load(), status: "fixed", fix: { commit: COMMIT, cause: "legacy" } });
  assert.equal(f.invoke("note", "--build", "43").code, 0);
  assert.match(f.invoke("note", "--build", "43", "--write").output, /no accepted verification/);
  assert.equal(f.invoke(...f.fixArgs).code, 0);
  assert.equal(f.load().verification.accepted, true);
});
