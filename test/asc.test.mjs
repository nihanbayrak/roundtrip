import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, verify } from "node:crypto";
import { makeToken, listFeedback } from "../src/asc.mjs";

test("a token is signed so Apple can verify it, and lives ten minutes", () => {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const token = makeToken({ keyId: "KEY123", issuerId: "issuer-1", privateKey }, 1_000_000);
  const [head, body, signature] = token.split(".");
  assert.ok(verify("sha256", Buffer.from(`${head}.${body}`), { key: publicKey, dsaEncoding: "ieee-p1363" }, Buffer.from(signature, "base64url")));
  assert.deepEqual(JSON.parse(Buffer.from(head, "base64url")), { alg: "ES256", kid: "KEY123", typ: "JWT" });
  assert.deepEqual(JSON.parse(Buffer.from(body, "base64url")), { iss: "issuer-1", iat: 1_000_000, exp: 1_000_600, aud: "appstoreconnect-v1" });
});

// Stands in for App Store Connect: answers each path from a table.
const fakeAsc = (pages) => ({ get: async (path) => pages[Object.keys(pages).find((k) => path.includes(k))] ?? null });

test("screenshot feedback becomes one item with its build number, comment and image links", async () => {
  const asc = fakeAsc({
    betaFeedbackCrashSubmissions: { data: [] },
    betaFeedbackScreenshotSubmissions: {
      data: [
        {
          id: "S1",
          attributes: {
            createdDate: "2026-09-28T12:18:02Z", comment: "It doesn’t work", deviceModel: "iPhone18_1", osVersion: "26.7",
            screenshots: [{ url: "https://apple.example/1.jpg" }],
            batteryPercentage: 14, connectionType: "WIFI",
            email: "tester@example.com", firstName: "Ada", lastName: "Lovelace",
          },
          relationships: { build: { data: { id: "B9" } } },
        },
      ],
      included: [{ type: "builds", id: "B9", attributes: { version: "2" } }],
    },
  });
  assert.deepEqual(await listFeedback(asc, "APP"), [
    {
      id: "S1", kind: "screenshot", createdDate: "2026-09-28T12:18:02Z", build: "2", device: "iPhone18_1", os: "26.7",
      comment: "It doesn’t work", screenshotUrls: ["https://apple.example/1.jpg"],
      state: { batteryPercentage: 14, connectionType: "WIFI" },
    },
  ]);
});

test("a crash report is listed as a crash, with no image links", async () => {
  const asc = fakeAsc({
    betaFeedbackCrashSubmissions: { data: [{ id: "C1", attributes: { createdDate: "2026-10-11T08:00:00Z", comment: null, deviceModel: "iPhone17_3", osVersion: "26.7" } }] },
    betaFeedbackScreenshotSubmissions: { data: [] },
  });
  const [item] = await listFeedback(asc, "APP");
  assert.equal(item.kind, "crash");
  assert.deepEqual(item.screenshotUrls, []);
  assert.equal(item.build, null);
});

test("a second page of feedback is followed", async () => {
  const asc = fakeAsc({
    betaFeedbackCrashSubmissions: { data: [] },
    "page=2": { data: [{ id: "S2", attributes: {} }] },
    betaFeedbackScreenshotSubmissions: { data: [{ id: "S1", attributes: {} }], links: { next: "https://api.example/next?page=2" } },
  });
  assert.deepEqual((await listFeedback(asc, "APP")).map((i) => i.id), ["S1", "S2"]);
});

// Records every write, and answers reads from a table.
function recordingAsc(pages) {
  const writes = [];
  return {
    writes,
    get: async (path) => pages[Object.keys(pages).find((k) => path.includes(k))] ?? null,
    patch: async (path, body) => (writes.push(["PATCH", path, body]), {}),
    post: async (path, body) => (writes.push(["POST", path, body]), {}),
  };
}

test("a build with no tester note yet gets one created in the default language", async () => {
  const { publishWhatToTest } = await import("../src/asc.mjs");
  const asc = recordingAsc({ "/v1/builds?": { data: [{ id: "B9" }] }, betaBuildLocalizations: { data: [] } });
  const locales = await publishWhatToTest(asc, "APP", "9", "Fixed things");
  assert.deepEqual(locales, ["en-US"]);
  assert.deepEqual(asc.writes, [[
    "POST",
    "/v1/betaBuildLocalizations",
    { data: { type: "betaBuildLocalizations", attributes: { locale: "en-US", whatsNew: "Fixed things" }, relationships: { build: { data: { type: "builds", id: "B9" } } } } },
  ]]);
});

test("a build that already has tester notes has every language updated", async () => {
  const { publishWhatToTest } = await import("../src/asc.mjs");
  const asc = recordingAsc({
    "/v1/builds?": { data: [{ id: "B9" }] },
    betaBuildLocalizations: { data: [{ id: "N1", attributes: { locale: "en-US" } }, { id: "N2", attributes: { locale: "de-DE" } }] },
  });
  assert.deepEqual(await publishWhatToTest(asc, "APP", "9", "Fixed things"), ["en-US", "de-DE"]);
  assert.deepEqual(asc.writes.map(([method, path]) => `${method} ${path}`), ["PATCH /v1/betaBuildLocalizations/N1", "PATCH /v1/betaBuildLocalizations/N2"]);
});

test("a build number Apple does not know is an error, not a silent no-op", async () => {
  const { publishWhatToTest } = await import("../src/asc.mjs");
  const asc = recordingAsc({ "/v1/builds?": { data: [] } });
  await assert.rejects(publishWhatToTest(asc, "APP", "99", "x"), /No build 99/);
});
