import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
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

test("the demo works when the user's git signs commits and runs hooks", () => {
  const dir = out();
  const cfg = join(dir, "gitconfig");
  writeFileSync(cfg, "[commit]\n\tgpgsign = true\n[gpg]\n\tprogram = false\n[core]\n\thooksPath = /nonexistent-hooks\n");
  const before = process.env.GIT_CONFIG_GLOBAL;
  process.env.GIT_CONFIG_GLOBAL = cfg;
  try {
    assert.equal(runDemo({ outDir: dir }).entries.length, 3);
  } finally {
    if (before === undefined) delete process.env.GIT_CONFIG_GLOBAL;
    else process.env.GIT_CONFIG_GLOBAL = before;
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the demo runs from a folder whose path has a space", () => {
  const parent = mkdtempSync(join(tmpdir(), "roundtrip space-"));
  const copy = join(parent, "with space");
  try {
    for (const p of ["bin", "src", "demo", "package.json"]) cpSync(join(ROOT, p), join(copy, p), { recursive: true });
    symlinkSync(join(ROOT, "node_modules"), join(copy, "node_modules"));
    execFileSync("node", [join(copy, "bin/roundtrip.mjs"), "demo", "--no-open"], { cwd: parent, stdio: "pipe" });
    assert.ok(existsSync(join(parent, "work/demo/index.html")));
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
});

test("schema works on a fresh clone with no config", () => {
  const cwd = mkdtempSync(join(tmpdir(), "roundtrip-fresh-"));
  try {
    const json = JSON.parse(execFileSync("node", [join(ROOT, "bin/roundtrip.mjs"), "schema"], { cwd, stdio: "pipe" }).toString());
    assert.ok(JSON.stringify(json).includes("visible_text"));
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

test("a case folder without case.json gets a readable error, not a stack trace", () => {
  const mine = mkdtempSync(join(tmpdir(), "roundtrip-mycase-"));
  try {
    assert.throws(() => runDemo({ outDir: join(mine, "out"), caseDir: mine }), /case\.json/);
    let stderr = "";
    try {
      execFileSync("node", [join(ROOT, "bin/roundtrip.mjs"), "demo", "--no-open", "--case", mine], { cwd: mine, stdio: "pipe" });
    } catch (e) {
      stderr = e.stderr.toString();
    }
    assert.match(stderr, /case\.json/);
    assert.doesNotMatch(stderr, /at .*\.mjs:\d+/);
  } finally {
    rmSync(mine, { recursive: true, force: true });
  }
});

test("the README does not claim the demo fixes anything", () => {
  const readme = readFileSync(join(ROOT, "README.md"), "utf8");
  assert.doesNotMatch(readme, /a bug that is\s+fixed/);
  assert.doesNotMatch(readFileSync(join(ROOT, "examples/your-case/README.md"), "utf8"), /npx roundtrip/);
});
