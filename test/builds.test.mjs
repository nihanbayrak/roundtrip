import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildMap, compareBuilds, groundAtBuild } from "../src/builds.mjs";

// A throwaway repository with two "builds": commit A (build 41), commit B (build 43).
function repoWith(after) {
  const repo = mkdtempSync(join(tmpdir(), "roundtrip-test-"));
  const git = (...a) => execFileSync("git", ["-C", repo, ...a], { stdio: "pipe" }).toString().trim();
  git("init", "-q");
  git("config", "user.email", "t@example.com");
  git("config", "user.name", "t");
  mkdirSync(join(repo, "src"));
  writeFileSync(join(repo, "src/Sync.tsx"), `<Title>Your pantry</Title>\n<Banner>Sync failed. Tap to retry</Banner>\n`);
  git("add", "-A");
  git("commit", "-qm", "build 41");
  const a = git("rev-parse", "HEAD");
  after(repo);
  git("add", "-A");
  git("commit", "-qm", "build 43", "--allow-empty");
  return { repo, a };
}
const seen = ["Your pantry", "Sync failed. Tap to retry"];

test("text present at the tester's build but changed since is flagged", () => {
  const { repo, a } = repoWith((r) => writeFileSync(join(r, "src/Sync.tsx"), `<Title>Your pantry</Title>\n<Retry auto />\n`));
  try {
    const r = compareBuilds(seen, { repo, dirs: ["src"], testerCommit: a });
    assert.equal(r.atBuild.grounded, true);
    assert.equal(r.atBuild.screenFile, "src/Sync.tsx");
    assert.equal(r.changedSinceBuild, true);
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});

test("a screen that did not change is not flagged", () => {
  const { repo, a } = repoWith(() => {});
  try {
    assert.equal(compareBuilds(seen, { repo, dirs: ["src"], testerCommit: a }).changedSinceBuild, false);
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});

test("a screen file deleted since the tester's build is flagged", () => {
  const { repo, a } = repoWith((r) => rmSync(join(r, "src/Sync.tsx")));
  try {
    assert.equal(compareBuilds(seen, { repo, dirs: ["src"], testerCommit: a }).changedSinceBuild, true);
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});

test("grounding at a build reads that build's files, not the working tree", () => {
  const { repo, a } = repoWith((r) => writeFileSync(join(r, "src/Sync.tsx"), "nothing here\n"));
  try {
    assert.equal(groundAtBuild(seen, { repo, commit: a, dirs: ["src"] }).grounded, true);
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});

test("a missing build map is empty", () => {
  assert.deepEqual(buildMap(join(tmpdir(), "no-such-builds.json")), {});
});

test("text still in the screen file is not flagged even when another file now holds more of it", () => {
  const { repo, a } = repoWith((r) => {
    writeFileSync(join(r, "src/Other.tsx"), `Your pantry\nSync failed. Tap to retry\nYour pantry again\n`);
  });
  try {
    assert.equal(compareBuilds(seen, { repo, dirs: ["src"], testerCommit: a }).changedSinceBuild, false);
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});

test("a commit that is not a commit id is refused before git sees it", () => {
  const { repo } = repoWith(() => {});
  const target = join(repo, "PWNED");
  try {
    assert.throws(() => groundAtBuild(seen, { repo, commit: `--output=${target}`, dirs: ["src"] }), /not a commit id/);
    assert.equal(existsSync(target), false);
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});
