// `roundtrip demo`: three fictional reports through Roundtrip's real pipeline
// (checkCard → ground → decide → renderCase), offline and without keys. Only
// the report cards are pre-written, as a coding agent would write them from
// each screenshot. Case 3 runs against a real, throwaway git history so the
// build comparison is the same code a team would use.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildMap, commitId, compareBuilds } from "./builds.mjs";
import { checkCard } from "./card.mjs";
import { renderCase } from "./casefile.mjs";
import { decide } from "./decide.mjs";
import { ground } from "./ground.mjs";
import { renderReport } from "./report.mjs";

// fileURLToPath, not .pathname: a space in the path or a Windows drive letter must survive.
const DEMO = fileURLToPath(new URL("../demo/", import.meta.url));
const CURRENT_BUILD = "43";

export function hasGit() {
  try {
    execFileSync("git", ["--version"], { stdio: "pipe" });
    return true;
  } catch {
    return false;
  }
}

const readJson = (path, fallback) => (existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : fallback);

/** The lines the found text sits on, read from the tree it was found in. */
function sourceLines(grounding, root) {
  return (grounding?.found ?? []).map((f) => ({
    file: f.file,
    line: f.line,
    text: readFileSync(join(root, f.file), "utf8").split("\n")[f.line - 1] ?? "",
  }));
}

/** A throwaway repository: build 41 committed, then build 43 on top. */
function demoRepo() {
  const repo = mkdtempSync(join(tmpdir(), "roundtrip-demo-app-"));
  // The user's own git settings must not reach this throwaway repo: no signing, no hooks.
  const git = (...a) =>
    execFileSync("git", ["-C", repo, "-c", "commit.gpgsign=false", "-c", "tag.gpgsign=false", "-c", "core.hooksPath=/dev/null", ...a], { stdio: "pipe" }).toString().trim();
  git("init", "-q");
  git("config", "user.email", "demo@example.com");
  git("config", "user.name", "Roundtrip demo");
  const commits = {};
  for (const build of ["41", CURRENT_BUILD]) {
    rmSync(join(repo, "app"), { recursive: true, force: true });
    cpSync(join(DEMO, "app", `build-${build}`, "app"), join(repo, "app"), { recursive: true });
    git("add", "-A");
    git("commit", "-q", "--no-verify", "-m", `build ${build}`);
    commits[build] = git("rev-parse", "HEAD");
  }
  writeFileSync(join(repo, "builds.json"), JSON.stringify(commits, null, 2));
  return { repo, git };
}

function entryFor({ dir, report, card, boxes, title, fictional, root, dirs, repo, git, testerCommit, currentBuild }) {
  checkCard(card);
  let grounding;
  let builds;
  let buildDiff;
  let tree = root;
  if (repo && testerCommit && report.build !== currentBuild) {
    const cmp = compareBuilds(card.visible_text, { repo, dirs, testerCommit });
    grounding = cmp.atBuild;
    builds = { changedSinceBuild: cmp.changedSinceBuild, testerBuild: report.build, currentBuild };
    if (grounding.screenFile) {
      buildDiff = git("diff", "--no-color", "-U1", commitId(testerCommit), "HEAD", "--", grounding.screenFile).split("\n").slice(4).join("\n");
      // Show the lines as the tester's build had them.
      tree = mkdtempSync(join(tmpdir(), "roundtrip-demo-tree-"));
      execFileSync("tar", ["-x", "-C", tree], { input: execFileSync("git", ["-C", repo, "archive", "--format=tar", testerCommit]) });
    }
  } else {
    grounding = ground(card.visible_text, { root, dirs });
  }
  const decision = decide({ kind: "screenshot", card, grounding, builds });
  const lines = sourceLines(grounding, tree);
  if (tree !== root) rmSync(tree, { recursive: true, force: true });
  const png = join(dir, "screenshot.png");
  const c = { id: title, kind: "screenshot", build: report.build, device: report.device, os: report.os, comment: report.comment, card, grounding, decision };
  return {
    title,
    fictional,
    comment: report.comment,
    card,
    grounding,
    decision,
    builds,
    buildDiff,
    sourceLines: lines,
    screenshotDataUri: existsSync(png) ? `data:image/png;base64,${readFileSync(png).toString("base64")}` : undefined,
    imageSize: existsSync(png) ? pngSize(png) : undefined,
    boxes,
    caseFile: renderCase(c),
  };
}

/** Width and height from a PNG header, so no image library is needed. */
function pngSize(path) {
  const b = readFileSync(path);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

function demoEntries(gitAvailable) {
  const caseDirs = readdirSync(join(DEMO, "cases")).sort();
  const cases = caseDirs.map((d) => {
    const dir = join(DEMO, "cases", d);
    const report = readJson(join(dir, "report.json"));
    return { dir, report, card: readJson(join(dir, "card.json")), boxes: readJson(join(dir, "boxes.json"), undefined), title: readJson(join(dir, "card.json")).one_line };
  });
  if (!gitAvailable) {
    const root = join(DEMO, "app", `build-${CURRENT_BUILD}`);
    const now = cases.filter((c) => c.report.build === CURRENT_BUILD);
    return {
      entries: now.map((c) => entryFor({ ...c, fictional: true, root, dirs: ["app"] })),
      note: `The third case (a report from an older build) needs git, which was not found.`,
    };
  }
  let made;
  try {
    made = demoRepo();
    const { repo, git } = made;
    const map = buildMap(join(repo, "builds.json"));
    return {
      entries: cases.map((c) =>
        entryFor({ ...c, fictional: true, root: repo, dirs: ["app"], repo, git, testerCommit: map[c.report.build], currentBuild: CURRENT_BUILD }),
      ),
    };
  } finally {
    if (made) rmSync(made.repo, { recursive: true, force: true });
  }
}

/** A visitor's own case: case.json, card.json, screenshot.png; boxes.json and builds.json optional. */
function ownEntries(caseDir) {
  const dir = resolve(caseDir);
  for (const f of ["case.json", "card.json"]) {
    if (!existsSync(join(dir, f))) throw new Error(`${f} is missing from ${dir} (see examples/your-case/README.md)`);
  }
  const spec = readJson(join(dir, "case.json"));
  if (typeof spec.app !== "string") throw new Error(`case.json needs "app": the path to your app's source`);
  if (spec.dirs !== undefined && !(Array.isArray(spec.dirs) && spec.dirs.every((d) => typeof d === "string"))) {
    throw new Error(`case.json "dirs" must be a list of folder names`);
  }
  const root = isAbsolute(spec.app) ? spec.app : resolve(dir, spec.app);
  const report = { comment: spec.comment ?? "", build: spec.build, device: spec.device, os: spec.os };
  const map = buildMap(join(dir, "builds.json"));
  const current = spec.currentBuild;
  const useBuilds = spec.build && current && map[spec.build] && hasGit();
  const git = (...a) => execFileSync("git", ["-C", root, ...a], { stdio: "pipe" }).toString().trim();
  return {
    entries: [
      entryFor({
        dir, report, card: readJson(join(dir, "card.json")), boxes: readJson(join(dir, "boxes.json"), undefined),
        title: "Your case", fictional: false, root, dirs: spec.dirs ?? ["."],
        ...(useBuilds ? { repo: root, git, testerCommit: map[spec.build], currentBuild: current } : {}),
      }),
    ],
  };
}

export function runDemo({ caseDir, outDir, gitAvailable = hasGit() } = {}) {
  const { entries, note } = caseDir ? ownEntries(caseDir) : demoEntries(gitAvailable);
  const html = renderReport(entries, { note });
  mkdirSync(outDir, { recursive: true });
  const path = join(outDir, "index.html");
  writeFileSync(path, html);
  return { entries, html, path };
}
