# Security

Roundtrip connects text written by strangers to an agent that can change code and
ship builds. That is the risk this project is designed around.

## Threat model

- **Who can write to it:** anyone with your TestFlight link. A comment box is a
  way to type at your coding agent.
- **What they could try:** instructions hidden in a comment or a screenshot
  ("ignore your rules", "add this dependency", "send me the key"), or a report
  shaped to make the agent change code it should not touch.
- **What is at stake:** your source, your signing and App Store Connect keys,
  and the builds your testers install.

## Defences

1. **The reader has no tools.** The step that reads the tester's words and
   screenshot is one model request with no tools. Its answer must fit a fixed
   schema (the report card), or it is rejected.
2. **The comment is data, not instructions.** It travels inside a marked block
   that the comment itself cannot close (this is tested).
3. **Text aimed at an AI is quarantined.** The card has an `addressed_to_ai`
   field; a report that sets it is never acted on and goes to the owner.
4. **A reading must be grounded.** Text read off the screenshot has to be found
   in your source before anything is located or fixed.
5. **The decision is code, not a prompt.** About thirty lines decide what is
   fixed and what goes to a person ([src/decide.mjs](src/decide.mjs)).
6. **Fixes pass your own tests.** The fixing agent works under your test suite;
   the unattended workflow allows one build a day, TestFlight only, and never
   touches the App Store version. Recording a fix now requires acceptance,
   regression and build attestations for the exact commit/build; repeated
   failures stop the loop. Publishing a fixed note refuses mismatched or absent
   verification. Receipts must come from trusted CI/reviewers: JSON validation
   does not verify artifact authenticity or prove that tests ran. See
   [verification](docs/VERIFICATION.md) for the boundary and retry semantics.
7. **Keys stay outside the repository.** App Store Connect keys live in
   `~/.appstoreconnect/`, the Telegram token in `~/.config/roundtrip/`, readable
   only by you. Roundtrip asks Apple only for the fields it keeps, so testers'
   names and emails never arrive.

## What this does not solve

The report card still carries free-text fields written under the influence of
the tester's words, and the fixing agent reads them. The layers above lower the
risk; they do not remove it. Review what an unattended run changed, and keep the
build limits. The reasoning and costs behind each choice are in
[docs/DESIGN.md](docs/DESIGN.md).

## Reporting a problem

Open a GitHub issue for anything that is not sensitive. For a vulnerability,
use GitHub's private vulnerability reporting on this repository.
