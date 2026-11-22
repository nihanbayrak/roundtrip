import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { checkCard } from "../src/card.mjs";
import { decide } from "../src/decide.mjs";
import { ground } from "../src/ground.mjs";

const DEMO = new URL("../demo/", import.meta.url).pathname;
const CASES = join(DEMO, "cases");
const read = (dir, f) => JSON.parse(readFileSync(join(CASES, dir, f), "utf8"));
const at = (build, card) => ground(card.visible_text, { root: join(DEMO, "app", `build-${build}`), dirs: ["app"] });

test("there are three demo cases and every card passes the gate", () => {
  const dirs = readdirSync(CASES).sort();
  assert.deepEqual(dirs, ["1-sync-spinner", "2-share-list", "3-old-scan-error"]);
  for (const d of dirs) checkCard(read(d, "card.json"));
});

test("case 1: a bug on the current build is fixed", () => {
  const card = read("1-sync-spinner", "card.json");
  const g = at(43, card);
  assert.equal(g.screenFile, "app/pantry.tsx");
  assert.equal(decide({ kind: "screenshot", card, grounding: g }).action, "fix");
});

test("case 2: a feature request is the owner's call", () => {
  const card = read("2-share-list", "card.json");
  assert.equal(card.kind, "feature_request");
  assert.equal(decide({ kind: "screenshot", card, grounding: at(43, card) }).action, "product-decision");
});

test("case 3: the screen the tester saw exists at build 41 and has changed by build 43", () => {
  const card = read("3-old-scan-error", "card.json");
  assert.equal(read("3-old-scan-error", "report.json").build, "41");
  const then = at(41, card);
  assert.equal(then.screenFile, "app/scan.tsx");
  const now = readFileSync(join(DEMO, "app/build-43/app/scan.tsx"), "utf8");
  assert.ok(then.found.some((f) => !now.includes(f.text)));
});

test("every case is labelled fictional", () => {
  for (const d of readdirSync(CASES)) assert.match(read(d, "report.json").device, /fictional/i);
});

test("every case has a screenshot, and every highlighted box is text the card read", () => {
  for (const d of readdirSync(CASES)) {
    assert.ok(existsSync(join(CASES, d, "screenshot.png")), d);
    const card = read(d, "card.json");
    const boxes = read(d, "boxes.json");
    assert.ok(boxes.length > 0, d);
    for (const b of boxes) {
      assert.ok(card.visible_text.includes(b.text), `${d}: ${b.text}`);
      for (const k of ["x", "y", "w", "h"]) assert.equal(typeof b[k], "number");
    }
  }
});

test("the your-case template names every field the demo reads", () => {
  const spec = JSON.parse(readFileSync(new URL("../examples/your-case/case.example.json", import.meta.url), "utf8"));
  for (const k of ["comment", "app", "dirs"]) assert.ok(k in spec, k);
});
