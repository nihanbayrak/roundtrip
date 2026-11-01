import { test } from "node:test";
import assert from "node:assert/strict";
import { deviceState, describe, hints } from "../src/signals.mjs";

test("a tester's name and email are never kept, whatever Apple sends", () => {
  const state = deviceState({ email: "a@b.c", firstName: "Ada", lastName: "Lovelace", batteryPercentage: 50, locale: "de-DE" });
  assert.deepEqual(state, { batteryPercentage: 50, locale: "de-DE" });
});

test("a low battery, a nearly full disk and no network each become a hint", () => {
  const h = hints({ batteryPercentage: 9, diskBytesAvailable: 800 * 1024 ** 2, connectionType: "NONE" });
  assert.equal(h.length, 3);
  assert.match(h[0], /Battery at 9%/);
  assert.match(h[1], /0\.8 GB free/);
  assert.match(h[2], /No network/);
});

test("a report sent seconds after launch points at launch code; a long session at built-up state", () => {
  assert.match(hints({ appUptimeInMilliseconds: 12_000 })[0], /open 12 s: look at launch/);
  assert.match(hints({ appUptimeInMilliseconds: 45 * 60_000 })[0], /open 45 min: state built up/);
});

test("an ordinary device gives no hints, so nothing is invented", () => {
  assert.deepEqual(hints({ batteryPercentage: 80, diskBytesAvailable: 50 * 1024 ** 3, connectionType: "WIFI", appUptimeInMilliseconds: 5 * 60_000 }), []);
  assert.deepEqual(hints(), []);
});

test("the device is described in one plain line", () => {
  assert.equal(describe({ connectionType: "WIFI", batteryPercentage: 62, diskBytesAvailable: 40 * 1024 ** 3, appUptimeInMilliseconds: 90_000, locale: "en-GB" }),
    "WIFI, battery 62%, 40 GB free, open 2 min, en-GB");
  assert.equal(describe({}), "");
});
