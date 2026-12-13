# Design decisions

Each decision below says what was chosen, why, and what it costs. The costs are
real; a design that lists none has not been tested.

## 1. A pipeline of small stages, not one large agent

**Chosen.** Six stages (intake, read, locate, decide, notify, close the loop)
that each read and write one `case.json` per report.

**Why.** A model is used only where judgment is needed: reading a screenshot,
and later, fixing code. Everything that has to be predictable — who gets told,
what gets fixed, how often a build goes out — is ordinary code with tests. Any
stage can be re-run, and a person can open the case file and see exactly why a
report ended up where it did.

**Cost.** More moving parts than a single prompt, and the stages must agree on
the shape of the case file.

## 2. The model that reads a stranger's text can do nothing else

**Chosen.** The reading step is one request with no tools, and its answer must
fit a fixed schema. The comment travels inside a marked data block that the
comment itself cannot close. The card has a field, `addressed_to_ai`, and a
report that sets it is quarantined by the policy.

**Why.** A feedback box is a way for anyone with a beta link to type at an agent
that can change code and ship builds. Separating "the model that reads untrusted
text" from "the agent that has permissions" is the main defence.

**Cost.** The card still carries free-text fields written under the influence of
the tester's words, and the fixing agent reads them. This lowers the risk; it
does not remove it. That is why a fix must still pass the project's own tests,
and why builds are limited and never touch the App Store version.

## 3. A reading is checked against the code before it is trusted

**Chosen.** The card lists text read off the screen. Those strings are searched
for in the source. The file that holds the most of them is taken as the screen;
a tie claims no screen; a card that matches nothing is sent to a person.

**Why.** It catches a reader that invented a screen, and it hands the fixer a
file and line numbers instead of a description.

**Cost.** Text assembled at run time ("3 items to buy") is never found, and an
app whose strings live behind translation keys will match less. Strings shorter
than eight characters are ignored because they match by accident.

**Learned by testing.** The first run on real reports pointed at five files,
because it took the first file containing each string. A screen title is often
repeated on a link elsewhere. Ranking files by how much of the screenshot they
hold fixed it; the case is a test.

## 4. The decision is a function, not a prompt

**Chosen.** About thirty lines decide the outcome: `fix`, `ask-human`,
`product-decision`, `no-action` or `quarantine`.

**Why.** "Should an AI change this without asking?" is the most important
question in the system, so the answer has to be readable, reviewable and the
same every time. Only a bug or wrong data, with evidence, at better than low
confidence, on a located screen, is fixed without a person.

**Cost.** It is coarse. A report the reader mislabels as a bug passes the
policy; the remaining protection is that the fixing agent must show the cause
with a failing test before changing anything.

## 5. Feature requests are never built; the owner is told instead

**Chosen.** A feature request or design opinion becomes `product-decision`. No
code changes. The owner gets one Telegram message with the tester's words, what
they wanted, the screen, and the line "Nothing was changed."

**Why.** Deciding what the product should become is the owner's job. But a
request that is only filed is a request lost, so the system's duty is to make
sure a person sees it.

**Cost.** The owner gets a message per waiting report. Which decisions notify is
a setting.

## 6. The owner's message is plain text, sent once, and carries no screenshot

**Chosen.** No markup mode, link previews off, one message per case recorded in
the case file. The bot token lives outside the repository, is scrubbed from
every error, and the setup command refuses to run without a real terminal. A
failed message is retried on the next run and never blocks the rest.

**Why.** The message quotes a stranger. With no markup, their text cannot be
made to look like part of the system's own message, and nothing in it is fetched
on the owner's behalf. The screenshot may show where the tester lives or what
they buy; it stays on the owner's machine instead of going to a third service.

**Cost.** The owner has to open the case to see the image.

## 7. The tester is told in "What to Test", not by email

**Chosen.** The next build's note lists each report it fixes, with the day and
build it was sent from. Publishing is a dry run unless `--write` is given.

**Why.** It is where testers already look when a build arrives, and it needs no
new personal data and no new channel. It is dry-run by default because it is the
one thing this tool writes that other people see.

**Cost.** It is not personal: every tester sees every line.

## 8. Two readers, one gate

**Chosen.** A card can come from the Claude API or from a coding agent that
looked at the screenshot itself. Both pass the same schema check, and unknown
fields are refused.

**Why.** Inside an agent session a second paid API call is waste; in CI or a
hosted workflow there is no agent. The gate, not the reader, is what the rest of
the pipeline trusts.

**Cost.** The agent reader is the same agent that later fixes, so decision 2's
separation is weaker on that path. Use the API reader when testers are not
people you know.

## 9. A fix is recorded only with a cause and matching verification

**Chosen.** `roundtrip fixed` requires a full commit SHA, cause, build id and a
verification receipt. The receipt must contain successful build, acceptance and
regression checks for the same case/commit/build. Acceptance criteria are pinned
on the first attempt, include a behavior check and cannot be weakened on retry.
Repeated failures or the attempt budget stop the loop. Publishing a tester note
also checks the verified build.

**Why.** "Fixed" with no explanation is how the same bug comes back. The cause
goes into the case file and the tester's note comes from that record.

**Cost.** A trusted runner or reviewer must produce the evidence. The gate checks
completeness and consistency; it does not prove that the claimed tests ran or
authenticate their artifacts. A coding agent fabricating its own passing
receipt would defeat it. See [VERIFICATION.md](VERIFICATION.md).

## What it deliberately does not do

- Build feature requests or act on opinions.
- Email testers, or reply to them by any channel other than the build note.
- Touch the App Store version, its review, or any release setting.
- Use unofficial Apple endpoints or an Apple ID login. It uses the documented
  API with a team key.

## What is still missing

- **An evaluation set.** Two real reports are a backtest, not a measurement. The
  reader needs a labelled set of real screenshots with the expected kind and
  screen before anyone should quote an accuracy.
- **A live API read, a published note, a delivered Telegram message, and an
  unattended fix** that starts from this tool's own decision. Each is covered by
  tests; none has run for real.
- **Duplicates and sequences.** Two reports about the same problem are two
  cases, and two screenshots taken minutes apart are read separately.
