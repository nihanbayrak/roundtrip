// Which code did the tester actually run? A report is about the build on their
// phone, not the branch on your laptop. A team's CI writes build number →
// commit into builds.json; here the screen is grounded at that commit and then
// on the current tree, so "this screen has changed since" is visible before
// anyone investigates code the tester never ran.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ground, normalize } from "./ground.mjs";

/** Build number → commit, as CI records it. Missing file: no history known. */
export function buildMap(path) {
  return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : {};
}

/**
 * A commit id, checked before it reaches git: a builds.json from someone else's
 * case folder could otherwise pass an option such as --output=… to git.
 */
export function commitId(value) {
  if (typeof value !== "string" || !/^[0-9a-f]{7,40}$/i.test(value)) {
    throw new Error(`not a commit id: ${JSON.stringify(value)} (builds.json must map build numbers to commit hashes)`);
  }
  return value;
}

/** `ground()` on the tree of one commit, exported to a temporary folder and removed after. */
export function groundAtBuild(visibleText, { repo, commit, dirs }) {
  commitId(commit);
  const dir = mkdtempSync(join(tmpdir(), "roundtrip-build-"));
  try {
    const tar = execFileSync("git", ["-C", repo, "archive", "--format=tar", commit], { maxBuffer: 1 << 30 });
    execFileSync("tar", ["-x", "-C", dir], { input: tar });
    return ground(visibleText, { root: dir, dirs: dirs.filter((d) => existsSync(join(dir, d))) });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * The screen at the tester's build and now. It has changed when the file that
 * held the screen is gone, or no longer holds any one of the strings it held.
 */
export function compareBuilds(visibleText, { repo, dirs, testerCommit }) {
  const atBuild = groundAtBuild(visibleText, { repo, commit: testerCommit, dirs });
  const now = ground(visibleText, { root: repo, dirs: dirs.filter((d) => existsSync(join(repo, d))) });
  let changedSinceBuild = false;
  if (atBuild.grounded && atBuild.screenFile) {
    const file = join(repo, atBuild.screenFile);
    if (!existsSync(file)) changedSinceBuild = true;
    else {
      // Read the screen file itself: another file holding the same words must not hide a change.
      const lines = readFileSync(file, "utf8").split("\n").map(normalize);
      const held = atBuild.found.filter((f) => f.file === atBuild.screenFile).map((f) => normalize(f.text));
      changedSinceBuild = held.some((t) => !lines.some((l) => l.includes(t)));
    }
  }
  return { atBuild, now, changedSinceBuild };
}
