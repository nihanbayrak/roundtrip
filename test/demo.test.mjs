import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runDemo } from "../src/demo.mjs";

const ROOT = new URL("../", import.meta.url).pathname;
const out = () => mkdtempSync(join(tmpdir(), "roundtrip-demo-out-"));

test("the three cases end in three different outcomes", () => {
  const dir = out();
  try {
    const { entries, html, path } = runDemo({ outDir: dir });
    assert.deepEqual(entries.map((e) => e.decision.action), ["fix", "product-decision", "ask-human"]);
    assert.ok(entries[2].decision.reasons.some((r) => r.includes("build 41") && r.includes("build 43")));
    assert.equal(entries[2].builds.changedSinceBuild, true);
    assert.match(entries[2].buildDiff, /Couldn't read this barcode/);
    assert.ok(existsSync(path));
    assert.ok(html.includes("3 reports"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("without git, the first two cases still run and the page says why the third is missing", () => {
  const dir = out();
  try {
    const { entries, html } = runDemo({ outDir: dir, gitAvailable: false });
    assert.deepEqual(entries.map((e) => e.decision.action), ["fix", "product-decision"]);
    assert.match(html, /git/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("your own case runs with no boxes and no build", () => {
  const dir = out();
  const mine = mkdtempSync(join(tmpdir(), "roundtrip-mycase-"));
  try {
    cpSync(join(ROOT, "demo/cases/1-sync-spinner/card.json"), join(mine, "card.json"));
    cpSync(join(ROOT, "demo/cases/1-sync-spinner/screenshot.png"), join(mine, "screenshot.png"));
    writeFileSync(join(mine, "case.json"), JSON.stringify({ comment: "mine", app: join(ROOT, "demo/app/build-43"), dirs: ["app"] }));
    const { entries } = runDemo({ outDir: dir, caseDir: mine });
    assert.equal(entries.length, 1);
    assert.equal(entries[0].decision.action, "fix");
    assert.equal(entries[0].builds, undefined);
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(mine, { recursive: true, force: true });
  }
});

test("a fresh clone with no config runs the demo", () => {
  const cwd = mkdtempSync(join(tmpdir(), "roundtrip-fresh-"));
  try {
    execFileSync("node", [join(ROOT, "bin/roundtrip.mjs"), "demo", "--no-open"], { cwd, stdio: "pipe" });
    assert.ok(readFileSync(join(cwd, "work/demo/index.html"), "utf8").includes("<section"));
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
