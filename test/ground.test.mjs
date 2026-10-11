import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ground } from "../src/ground.mjs";

function repo(files) {
  const root = mkdtempSync(join(tmpdir(), "roundtrip-"));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(root, path, ".."), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

test("text read off the screenshot is located in the source, with file and line", () => {
  const root = repo({ "app/shop-plan.tsx": "import x;\n<Display>Where to go</Display>\n" });
  const g = ground(["Where to go"], { root, dirs: ["app"] });
  assert.deepEqual(g.found, [{ text: "Where to go", file: "app/shop-plan.tsx", line: 2 }]);
  assert.equal(g.grounded, true);
});

test("capitals on screen match the sentence case the code was written in", () => {
  const root = repo({ "app/a.tsx": "<Eyebrow>Shops near you</Eyebrow>" });
  assert.equal(ground(["SHOPS NEAR YOU"], { root, dirs: ["app"] }).grounded, true);
});

test("three typed dots match the single ellipsis character in the code", () => {
  const root = repo({ "app/a.tsx": "<Meta>Looking up shops around you…</Meta>" });
  assert.equal(ground(["Looking up shops around you..."], { root, dirs: ["app"] }).grounded, true);
});

test("text that is nowhere in the code is reported missing and grounds nothing", () => {
  const root = repo({ "app/a.tsx": "<Text>Hello there</Text>" });
  const g = ground(["3 items to buy · 4 shops nearby"], { root, dirs: ["app"] });
  assert.deepEqual(g.missing, ["3 items to buy · 4 shops nearby"]);
  assert.equal(g.grounded, false);
});

test("a short word is too common to prove which screen this is", () => {
  const root = repo({ "app/a.tsx": "const Milk = 1; // Back" });
  const g = ground(["Milk", "Back"], { root, dirs: ["app"] });
  assert.equal(g.grounded, false);
});

test("installed packages are never searched", () => {
  const root = repo({ "app/node_modules/x/index.js": "Where to go", "app/a.tsx": "nothing" });
  assert.equal(ground(["Where to go"], { root, dirs: ["app"] }).grounded, false);
});

test("the screen is the file holding most of the screenshot's text, not the first file holding any of it", () => {
  const root = repo({
    "app/a-link.tsx": "<Link>Where to go</Link>",
    "app/shop-plan.tsx": "x\n<Display>Where to go</Display>\n<Eyebrow>Shops near you</Eyebrow>\n<Eyebrow>Your list</Eyebrow>",
  });
  const g = ground(["Where to go", "SHOPS NEAR YOU", "YOUR LIST"], { root, dirs: ["app"] });
  assert.equal(g.screenFile, "app/shop-plan.tsx");
  assert.deepEqual(g.found.find((f) => f.text === "Where to go"), { text: "Where to go", file: "app/shop-plan.tsx", line: 2 });
});

test("when two files hold equally much, no single screen is claimed", () => {
  const root = repo({ "app/a.tsx": "<T>Where to go</T>", "app/b.tsx": "<T>Where to go</T>" });
  const g = ground(["Where to go"], { root, dirs: ["app"] });
  assert.equal(g.screenFile, null);
  assert.equal(g.grounded, true);
});
