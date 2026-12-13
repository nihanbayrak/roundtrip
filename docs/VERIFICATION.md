# Evidence before a fix is recorded

`roundtrip fixed` now requires a successful build, acceptance checks and
regression checks for the exact case, full commit SHA and build id. Its input is
a local JSON receipt produced by your trusted CI/test adapter or reviewer.
Roundtrip does not run an iOS build, launch a simulator, execute a receipt's
strings, upload anything, or call Apple during verification.

Define the expected behavior before the repair, outside tester-controlled text:

```json
[
  {
    "id": "sync-finishes",
    "description": "A network error settles the spinner and leaves retry available",
    "kind": "behavior"
  }
]
```

Save that as `criteria.json`. Each criterion needs a unique id and a description;
at least one must have kind `behavior`. A screenshot can support a `visual`
criterion, but cannot pass a behavior criterion. After building and checking
the proposed fix, your adapter produces `evidence.json`:

```json
{
  "caseId": "sync-spinner",
  "commit": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "build": "43",
  "buildCheck": {"status": "passed", "artifact": "ci/build-43.log"},
  "acceptance": [
    {"id": "sync-finishes", "method": "test", "status": "passed", "artifact": "ci/sync-error.txt"}
  ],
  "regression": [
    {"id": "existing-suite", "method": "test", "status": "passed", "artifact": "ci/regression.txt"}
  ]
}
```

The hash and artifacts above are illustrative, not real build evidence. Replace
them with the full SHA, build id and retained logs from your own run. Behavior
checks may use `test` or `manual`; use `manual` only for a review a person actually
performed. Regression checks must use `test`, and skipped checks do not pass.

```bash
npx roundtrip fixed <id> --commit <full-sha> --cause "<cause>" --build 43 --criteria criteria.json --evidence evidence.json
```

The first attempt stores the criteria; retries can omit `--criteria`. Criteria
cannot be changed within the loop. Each receipt attempt is retained in the case
file. Three failed attempts exhaust the default budget (config:
`verification.maxAttempts`, integer 1–10). An identical set of failing check ids
stops on its second occurrence, even if the build number, commit or failure
wording changed. A stopped case becomes `ask-human`; the command refuses to
continue until a person reviews the case. There is deliberately no automated
reset flag. Missing command arguments or malformed JSON are input errors, not
repair attempts; an external scheduler must bound its own invocation retries.

Only accepted evidence records `fixed`. Publishing a tester note also checks
that every included fix was verified for the requested build. Existing records
without evidence can still be previewed; an unannounced old record originally
triaged as `fix` can be re-recorded with real evidence before publication. A
duplicate inherits its original report's fix and verification.

## Trust boundary and remaining work

This is a completeness and consistency gate, **not an attestation service**.
Artifact references are retained for review; this module does not open them,
verify their contents or signatures, or prove that the claimed tests ran. Keep
receipt production and criteria under trusted CI/reviewer control. Letting the
same coding agent fabricate a passing receipt defeats the gate. Passing tests
also cannot establish every business rule or the absence of regressions.

The existing screenshot intake/triage remains separate. Live device testing,
independent artifact validation, signing, TestFlight delivery and a complete
unattended repair orchestration remain adapter/integration work. The offline
demo below uses synthetic check results and performs none of those actions:

```bash
npm run demo:verification
```
