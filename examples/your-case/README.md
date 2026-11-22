# Try Roundtrip on a report from your own app

Put three files in a folder (this one is fine):

| File | What it is |
|---|---|
| `screenshot.png` | The tester's screenshot. |
| `card.json` | The report card: what the screenshot shows, in Roundtrip's fixed shape. Run `node bin/roundtrip.mjs schema` for the shape, then have your coding agent fill it in while looking at the screenshot, or write it by hand. |
| `case.json` | Copy `case.example.json`: the tester's words, `app` (your app's source root, relative to this folder or absolute) and `dirs` (the source folders to search). |

Then:

```bash
npm run demo -- --case examples/your-case
```

The page shows where that screen is in your code and what Roundtrip would decide.

Optional:

- `boxes.json`: `[{ "text", "x", "y", "w", "h" }]` in screenshot pixels, to box the text it read.
- **Which build the tester ran.** Add `build` and `currentBuild` to `case.json`, and a
  `builds.json` here mapping build numbers to commits in your app's git repository
  (`{ "41": "<commit>", "43": "<commit>" }`, the file your CI would write on each build).
  Roundtrip then grounds the report at the tester's commit and tells you if that screen has
  changed since.

Nothing here leaves your machine.
