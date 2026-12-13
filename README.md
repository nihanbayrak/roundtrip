# Roundtrip

[![test](https://github.com/nihanbayrak/roundtrip/actions/workflows/test.yml/badge.svg)](https://github.com/nihanbayrak/roundtrip/actions/workflows/test.yml)
![license: MIT](https://img.shields.io/badge/license-MIT-0B3B2E)

![Roundtrip: a TestFlight report goes in, a fixed build comes back, and the tester is told](docs/social-preview.png)

Beta testers send a screenshot and four words: "It doesn't work." Roundtrip reads
the screenshot, works out what the tester was trying to do, finds that screen in
your code, decides whether it is a bug or a decision for you, and, when a fix
ships, writes the tester's own report back into the next build's "What to Test".

```
intake ──▶ read ──▶ locate ──▶ decide ──┬──▶ fix ──▶ ship ──▶ tell the tester
 Apple     vision    grep       policy  │   agent    CI       "What to Test"
                                        └──▶ tell the owner
                                             Telegram
```

## Try it in 30 seconds

```bash
git clone https://github.com/nihanbayrak/roundtrip && cd roundtrip
npm install
npm run demo
```

No Apple account, no API key, no config. Three reports from a fictional app go
through Roundtrip's real pipeline and end three different ways: a bug that is
sent for a fix, a feature request that goes to the product owner, and a report from an
old build whose screen has changed since, so a person checks the current build
before anyone investigates code the tester never ran.

![The demo: a report from build 41, whose screen changed before build 43, goes to a person](docs/demo-report.png)

Then try a report from your own app: [examples/your-case](examples/your-case).

## The decision before the fix

Letting an agent fix bug reports is no longer new. Expo documents
[triaging a bug report with an AI agent](https://docs.expo.dev/agentic-workflows/bug-triage/),
and [testflight-feedback-fix](https://github.com/nicejungle/testflight-feedback-fix)
runs TestFlight feedback through an AI fix to a deployed build. Roundtrip's
weight is on the step before any code changes: should this report be acted on
at all, and by whom?

| Question | How Roundtrip answers it |
|---|---|
| What did the tester mean? | A vision model fills a fixed report card from the screenshot |
| Is that reading real? | On-screen text is searched for in your source; no match, no trust |
| Engineering's call, or the product owner's? | A written ~30-line policy: proven bugs are fixed, opinions and requests go to the owner |
| Can the tester's text steer the agent? | The reader has no tools; text aimed at an AI is quarantined |
| Was the tester told? | The next build's "What to Test" names their report |
| What is on record? | One case file per report: words, reading, decision, cause, commit |

## The six ideas

1. **The screenshot is the bug report.** Testers write almost nothing. The title,
   the spinner, the status-bar icons say the rest. A vision model reads them into
   a report card with a fixed shape: screen, goal, problem, kind, evidence,
   confidence.

2. **A reading has to be grounded.** The card lists text it read off the screen.
   Roundtrip searches your source for those strings. The file holding most of
   them is the screen the tester was on, and a card that matches nothing is not
   acted on.

3. **Not every report is a bug.** A plain function decides: a proven bug on a
   located screen is fixed; a design opinion or feature request is the owner's
   decision; anything unclear goes to a person. The rule is about thirty lines you can
   read, not a model's mood.

4. **A stranger's text must not steer an agent that can ship.** A comment box is
   a way for anyone with your beta link to type at your coding agent. So the
   step that reads the comment can do nothing but fill in the card, the card's
   shape is enforced, and a report that tries to instruct an AI is quarantined.
   This lowers the risk; it does not remove it, which is why fixes still pass
   your own tests before anything is built.

5. **Close the loop where the tester already is.** No email, no new channel. The
   next build's "What to Test" says: "Fixed from your feedback: … (reported
   28 Sep, build 2)."

6. **What the machine will not decide reaches a person.** A feature request is
   not a bug, so nothing is built. But a request filed in a folder is a request
   lost, so every report that waits on the owner is sent to their phone, once:
   the tester's words, what they wanted, which screen, and "nothing was changed".

The reasoning behind each of these, with what it costs, is in
[docs/DESIGN.md](docs/DESIGN.md).

## Tried on two real reports

Both were sent from TestFlight on 28 September 2026 for the iPhone app
Conscious Eyes, by me, testing my own app. The full case files are in
[examples/conscious-eyes](examples/conscious-eyes).

| Tester wrote | Roundtrip read | Located | Decided |
|---|---|---|---|
| "It doesn't work" | Trip plan stuck on "Looking up shops around you..." | `app/shop-plan.tsx` | Fix (bug, medium confidence) |
| "I don't think there is egg and yogurt at dm" | A drugstore listed first for yogurt, milk and eggs | `app/shop-plan.tsx` | Fix (wrong data, high confidence) |

How to read this honestly: these two reports had already been fixed, 3 hours
35 minutes after they were sent, in sessions with a person in the loop. Roundtrip
was run on them afterwards as a backtest. It named `app/shop-plan.tsx` from the
screenshots alone, and that is the screen file the real fix changed most. The
first run got this wrong: it pointed at five files, because it took the first
file containing each string. Ranking files by how much of the screenshot they
hold fixed it, and that case is now a test.

## Use it

```bash
npm install
cp roundtrip.config.example.json roundtrip.config.json   # bundle id, source folders, key location
npx roundtrip intake          # fetch new crash and screenshot feedback
npx roundtrip read            # read, locate, decide
npx roundtrip list            # where every report stands
npx roundtrip notify          # message the owner about reports waiting on a person
npx roundtrip fixed <id> --commit <full-hash> --cause "<why>" --build 12 --criteria criteria.json --evidence evidence.json
npx roundtrip case            # write the case files
npx roundtrip note --build 12           # preview the tester note
npx roundtrip note --build 12 --write   # publish it to TestFlight
```

`read` has two readers, and both pass the same gate:

- **API**: set `ANTHROPIC_API_KEY`; Claude reads the screenshots.
- **Agent**: `roundtrip read <id> --card card.json`, where a coding agent that
  looked at the screenshot wrote the card. No API key.

The fix itself is done by your coding agent, under your own tests. Before a fix
is recorded, a local [verification gate](docs/VERIFICATION.md) requires
acceptance, regression and successful-build evidence tied to the exact commit
and build. Screenshot-only behavior checks fail. Repeated failures or an
exhausted attempt budget send the case to a person. Publishing a tester note
also checks that the evidence belongs to that build. Try the synthetic gate
demo with `npm run demo:verification`; it builds and uploads nothing.

[workflows/claude-code.md](workflows/claude-code.md) is a prompt for running the
whole loop unattended, with the limits that make that reasonable: tests must
pass, one build a day, TestFlight only, never the App Store version.

For the messages, create a bot with Telegram's @BotFather and run
`npx roundtrip telegram-setup` in your own terminal. It asks for the token
without showing it, finds your chat when you press Start, and saves both to
`~/.config/roundtrip/telegram.json`, readable only by you. On a hosted runner,
set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` instead.

You need an App Store Connect team API key (App Manager). It stays outside the
repository: ids in `~/.appstoreconnect/<app>.json`, the `.p8` in
`~/.appstoreconnect/private_keys/`.

## What is proven and what is not

- Proven on real data: intake from Apple, grounding against a real codebase, the
  decision policy, case files, composing the tester note.
- Covered by automated tests: the API reader's request and its refusal and
  bad-answer paths; publishing the tester note; sending the Telegram message;
  verification receipt checks, retry stops and the CLI publication gate.
- Verification receipts are attestations from your own runner/reviewer. Artifact
  authenticity and execution are not established by accepting a JSON file.
- Not run yet: a live API read, a published note, a Telegram message actually
  delivered, and an unattended fix that starts from Roundtrip's own decision.
- Apple only returns feedback a tester chose to send. A crash nobody shared is
  invisible here.

## Roadmap

Ideas, not promises. The next step is whichever one a real team asks for.

- **Build-aware `read`.** The demo already grounds a report at the commit the tester
  ran; next is wiring `builds.json` from CI into the real `read` command.
- **Explainable duplicates.** Show why two reports were grouped, weigh symptom, build
  and expected behaviour alongside shared screen text, and let a maintainer split a
  wrong group.
- **A small triage benchmark.** Twenty synthetic or consented cases (two bugs on one
  screen, one bug in two languages, an old-build report, a feature request, an
  unreadable screenshot), scoring screen matching, routing, wrong merges and how
  often it rightly asks for help.
- **One fresh report all the way through**, published as a timeline of what the tool
  did and what a person did.
- **A reproduction assistant**: suggested steps with the unknowns marked, device and
  network hints carried over, handed to a simulator workflow.
- **A product manager's beta inbox**: bugs, confusing UX, requests, wrong data and
  praise, grouped by what testers were trying to do.
- **A release report**: what broke in this beta, which fixes are in the next build,
  what came back.
- **Data-heavy and AI apps**: trace a questionable recommendation to stale data, a
  ranking error or misleading copy.
- **Multilingual testing**: match German or Turkish screenshot text through
  localisation keys to source files.
- **A clarifying question** when the evidence is thin, drafted for the team to send.
- **Local-first**: local OCR, an optional local vision reader, redaction before
  anything leaves the machine.
- **GitHub-native**: a reusable Action, issue templates, and a PR check linking a fix
  to its report and test.

## License

MIT
