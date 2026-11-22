# Roundtrip demo: one command, three cases

22 Nov 2026. Nihan's call: build the demo first, then publish Roundtrip.

## Intent

A visitor should understand Roundtrip in 30 seconds without Apple or model credentials,
and leave with a reason to fork it. The point to land is the one an iOS team cares about:
**the same "it doesn't work" can need three different responses**, and Roundtrip shows why
each report gets the one it gets: what the tester saw, which screen, which source lines,
which build, and the decision.

## Goals

- `npm run demo` works on a fresh clone after `npm install`, offline, no keys, and opens a
  local HTML report.
- Three fictional cases on one fictional app, each ending differently:
  1. **A reproducible bug** → *fix* (screen found in the code, text present now).
  2. **A feature request** on the same app → *the owner decides*, nothing is built.
  3. **A report from an old build whose screen has since changed** → *ask a person, check the
     current build first*, because the text the tester saw exists at their build but not on
     the current branch.
- A folder, `examples/your-case/`, where someone drops a fourth case from their own app and
  runs the same command on it.

## Non-goals

- No live model call in the demo. Each case ships with the report card an agent wrote
  from the screenshot, and the report says so.
- Not the benchmark, PM inbox, multilingual mode, GitHub Action or other directions from
  Nihan's notes. Those go into a README roadmap.
- No change to intake, notify, issue filing or the tester note.

## Anti-goals

- Nothing real presented as fictional or the reverse: the fictional app, screenshots and
  cards are labelled as such; the two real Conscious Eyes cases stay where they are, labelled
  real.
- No faked pipeline: the demo runs the real `checkCard`, `ground`, `decide` and `renderCase`
  code. Only the card is pre-written.

## Approaches

- **Demo first, then publish** (chosen) vs publish now and demo later vs demo plus a 20-case
  benchmark. Nihan picked demo first: it is the reason to star, and the benchmark doubles the
  work before launch.
- **Old-build case:** build a real git history at demo time (chosen) vs two hard-coded
  snapshot folders compared directly. A real repository exercises the same code path a team
  would use; snapshot folders would be a demo-only shortcut.

## The design

### Fictional app: `demo/app/`

A tiny made-up Expo-style app, "Pantry" (a fridge and shopping list), only source files with
the visible strings: two screens is enough. Kept in two snapshots:
`demo/app/build-41/` and `demo/app/build-43/`. Between them, the screen of case 3 changed its
text (for example "Sync failed. Tap to retry" became an automatic retry with no banner).

### Build → commit, for real

- New `src/builds.mjs`:
  - `buildMap(path)` reads a `builds.json` (`{ "41": "<commit>", "43": "<commit>" }`), the file
    a team's CI would append to on every build.
  - `groundAtBuild(visibleText, { repo, commit, dirs })` exports that commit's tree with
    `git archive` into a temporary folder and runs the existing `ground()` on it, then removes
    the folder.
  - `compareBuilds(visibleText, { repo, dirs, testerCommit })` returns `{ atBuild, now,
    changedSinceBuild }`; `changedSinceBuild` is true when the text grounds at the tester's
    build but the same screen file no longer holds it on the current tree.
- `decide()` gains one rule, placed before "fix": a fixable report whose screen changed since
  the tester's build goes to `ask-human` with the reason "the screen has changed since build
  41; check the current build first". Existing behaviour is unchanged when no build history
  is given.
- The demo builds a throwaway git repository in a temporary folder from the two snapshots
  (commit build 41, then build 43), writes its `builds.json`, and runs the comparison there.
  Nothing is written inside the repo.

### Screenshots

Three PNGs, 1179 × 2556 (iPhone portrait), generated once from small HTML mockups of the
fictional app by `demo/make-screens.mjs` (Playwright, a dev-only step) and committed. Each case
records the on-screen boxes of its visible text, so the report can highlight them. Labelled
"fictional app" in a corner of each image.

### Cases: `demo/cases/<n>-<slug>/`

`report.json` (tester comment, build, device, kind), `card.json` (the agent-written card,
checked by `checkCard`), `screenshot.png`, `boxes.json`.

### Report

`npm run demo` (script `node bin/roundtrip.mjs demo [--case <folder>]`) writes
`work/demo/index.html` and opens it. One section per case, top to bottom:
- the screenshot with the matched text boxed,
- the tester's words and the card's reading,
- the source lines the text was found on (file:line, with the line shown),
- for case 3, "present in build 41 · changed before build 43" and the diff of that screen,
- the decision, its action and its reasons in plain words,
- a closing line contrasting the three outcomes.
Static HTML, no external requests, styled in the profile card's green.

### Your fourth case: `examples/your-case/`

A README telling the visitor to add a screenshot, a `card.json` (written by their coding
agent, or by hand), and the path to their app's source; then
`npm run demo -- --case examples/your-case`. Build comparison runs only if they give a
`builds.json` and a git repo.

### README

A "Try it in 30 seconds" section at the top with the command and a screenshot of the report;
a "Roadmap" section listing the directions from Nihan's notes as ideas, not promises.

## Constraints

- Node ≥ 20, `node --test`, existing dependencies only at runtime (`zod`). Playwright only
  for regenerating screenshots, never at demo time.
- `git` is required for case 3; without it the demo shows cases 1–2 and says why.
- All 94 existing tests keep passing.

## Settled after the builder check (my calls, not Nihan's)

1. **`decide()` input.** New optional argument `builds`: `{ changedSinceBuild, testerBuild,
   currentBuild }`. When it is given, `grounding` is the grounding *at the tester's build*
   (so case 3 is grounded and reaches the new rule), and the rule fires before "fix" with the
   reason "the screen has changed since build {testerBuild}; check build {currentBuild} first".
   Without `builds`, `decide()` behaves exactly as today.
2. **"Changed".** `changedSinceBuild` is true when, at the current tree, the at-build screen
   file is missing or renamed, or it no longer holds **any one** of the strings it held at the
   tester's build. One changed banner is enough to make a person look before an agent fixes.
3. **Scope.** Build comparison ships as a library (`src/builds.mjs`) and the `decide()` rule,
   used by the demo. Wiring it into the real `read` command (config key, case.json field,
   case-file section) goes on the roadmap, not in this launch.
4. **Report rendering.** A separate HTML renderer `src/report.mjs`; each case also shows the
   real `renderCase()` Markdown in a collapsible "case file" panel, so the existing renderer is
   exercised, not imitated. `casefile.mjs` does not change.
5. **Screenshots without a new dependency.** `demo/make-screens.py` uses the Python Playwright
   already installed on the author's machine; it is a dev-only script, run once, and the PNGs
   and `boxes.json` are committed. No npm dependency is added.
6. **Your own case.** `--case <dir>` reads `case.json` (`comment`, optional `build`, `app`: path
   to the source root relative to the folder or absolute, `dirs`: source folders), `card.json`
   and `screenshot.png`; `boxes.json` and `builds.json` are optional. With `--case`, the report
   shows only that case.
7. **CLI.** `demo` is dispatched before the config check, and the Anthropic SDK is imported
   lazily only where the API reader needs it, so a fresh clone needs no config or key.

## Left to the builder

The fictional app's exact screens and wording, the HTML layout, how the report is opened
(`open` / `xdg-open` / print the path), and test names.
