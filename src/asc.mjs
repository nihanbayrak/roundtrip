// App Store Connect: the official API only, with a team API key. Reads tester
// feedback and writes one thing — the "What to Test" note of a build.
import { createPrivateKey, sign } from "node:crypto";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { DEVICE_FIELDS, deviceState } from "./signals.mjs";

const API = "https://api.appstoreconnect.apple.com";
const b64url = (v) => Buffer.from(v).toString("base64url");

/** ES256, valid ten minutes (Apple allows twenty). */
export function makeToken({ keyId, issuerId, privateKey }, now = Math.floor(Date.now() / 1000)) {
  const head = b64url(JSON.stringify({ alg: "ES256", kid: keyId, typ: "JWT" }));
  const body = b64url(JSON.stringify({ iss: issuerId, iat: now, exp: now + 600, aud: "appstoreconnect-v1" }));
  const signature = sign("sha256", Buffer.from(`${head}.${body}`), { key: privateKey, dsaEncoding: "ieee-p1363" });
  return `${head}.${body}.${b64url(signature)}`;
}

/** The key stays outside every repo: ids in one JSON file, the .p8 beside it. */
export function loadCredentials(path) {
  const file = path.replace(/^~/, homedir());
  const { keyId, issuerId } = JSON.parse(readFileSync(file, "utf8"));
  const key = readFileSync(join(file, "..", "private_keys", `AuthKey_${keyId}.p8`), "utf8");
  return { keyId, issuerId, privateKey: createPrivateKey(key) };
}

export function connect(credentials) {
  const call = async (method, path, body) => {
    const res = await fetch(path.startsWith("http") ? path : API + path, {
      method,
      headers: { Authorization: `Bearer ${makeToken(credentials)}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    // A missing crash log is a normal answer; anything else that is not 2xx is not.
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`App Store Connect answered ${res.status} for ${method} ${path.split("?")[0]}: ${(await res.text()).slice(0, 300)}`);
    return res.status === 204 ? {} : res.json();
  };
  return { get: (path) => call("GET", path), patch: (path, body) => call("PATCH", path, body), post: (path, body) => call("POST", path, body) };
}

export async function appId(asc, bundleId) {
  const apps = await asc.get(`/v1/apps?filter[bundleId]=${bundleId}&fields[apps]=bundleId`);
  const id = apps?.data?.[0]?.id;
  if (!id) throw new Error(`This key cannot see an app with bundle id ${bundleId}.`);
  return id;
}

// Ask for exactly the fields kept, so the tester's name and email never arrive.
// Crash submissions have no `screenshots` field; asking for it is a 400.
const fieldsFor = (kind) => ["createdDate", "comment", "deviceModel", "osVersion", ...(kind === "screenshot" ? ["screenshots"] : []), "build", ...DEVICE_FIELDS].join(",");

/** Everything under TestFlight > Feedback: crashes first, then screenshots, newest first within each. */
export async function listFeedback(asc, app) {
  const items = [];
  for (const [kind, resource] of [["crash", "betaFeedbackCrashSubmissions"], ["screenshot", "betaFeedbackScreenshotSubmissions"]]) {
    let next = `/v1/apps/${app}/${resource}?sort=-createdDate&limit=50&include=build&fields[builds]=version&fields[${resource}]=${fieldsFor(kind)}`;
    while (next) {
      const page = await asc.get(next);
      const buildNumber = Object.fromEntries((page?.included ?? []).filter((i) => i.type === "builds").map((b) => [b.id, b.attributes?.version]));
      for (const item of page?.data ?? []) {
        const a = item.attributes ?? {};
        items.push({
          id: item.id,
          kind,
          createdDate: a.createdDate ?? null,
          build: buildNumber[item.relationships?.build?.data?.id] ?? null,
          device: a.deviceModel ?? null,
          os: a.osVersion ?? null,
          comment: a.comment ?? null,
          screenshotUrls: (a.screenshots ?? []).map((s) => s.url).filter(Boolean),
          state: deviceState(a),
        });
      }
      next = page?.links?.next ?? null;
    }
  }
  return items;
}

export async function crashLog(asc, id) {
  const log = await asc.get(`/v1/betaFeedbackCrashSubmissions/${id}/crashLog`);
  return log?.data?.attributes?.logText ?? null;
}

/**
 * Writes the "What to Test" note testers see for one build. A build that has
 * no note yet gets one in the default language; one that has notes gets every
 * language updated. Returns the languages written.
 */
export async function publishWhatToTest(asc, app, buildNumber, text, { locale = "en-US" } = {}) {
  const builds = await asc.get(`/v1/builds?filter[app]=${app}&filter[version]=${buildNumber}&fields[builds]=version&limit=1`);
  const build = builds?.data?.[0]?.id;
  if (!build) throw new Error(`No build ${buildNumber} for this app.`);
  const notes = (await asc.get(`/v1/builds/${build}/betaBuildLocalizations?fields[betaBuildLocalizations]=locale,whatsNew`))?.data ?? [];
  if (!notes.length) {
    await asc.post("/v1/betaBuildLocalizations", {
      data: { type: "betaBuildLocalizations", attributes: { locale, whatsNew: text }, relationships: { build: { data: { type: "builds", id: build } } } },
    });
    return [locale];
  }
  for (const note of notes) {
    await asc.patch(`/v1/betaBuildLocalizations/${note.id}`, { data: { type: "betaBuildLocalizations", id: note.id, attributes: { whatsNew: text } } });
  }
  return notes.map((n) => n.attributes?.locale);
}
