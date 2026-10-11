#!/usr/bin/env node
// roundtrip — a TestFlight report goes in, a fixed build comes back, and the
// tester is told. Each command is one stage; a report's whole history lives in
// one case.json so any stage can be re-run or inspected.
//
//   roundtrip intake                 fetch new crash and screenshot feedback
//   roundtrip read [id]              read screenshots, locate the screen, decide
//   roundtrip read <id> --card f.json  same, with a card an agent wrote (no API key)
//   roundtrip list                   every case and where it stands
//   roundtrip fixed <id> --commit <hash> --cause "<why it happened>" [--build N] [--guard "<test>"]
//   roundtrip case [id]              write the readable case file(s)
//   roundtrip note --build N         show the "What to Test" note for build N
//   roundtrip note --build N --write publish it to TestFlight
//
// Every command takes --config <file> (default: ./roundtrip.config.json).

import Anthropic from "@anthropic-ai/sdk";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { appId, connect, crashLog, listFeedback, loadCredentials, publishWhatToTest } from "../src/asc.mjs";
import { checkCard } from "../src/card.mjs";
import { renderCase } from "../src/casefile.mjs";
import { composeWhatToTest } from "../src/closeloop.mjs";
import { decide } from "../src/decide.mjs";
import { ground } from "../src/ground.mjs";
import { understand } from "../src/understand.mjs";

const args = process.argv.slice(2);
const command = args[0];
const flag = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const has = (name) => args.includes(name);
const positional = args.slice(1).find((a, i, rest) => !a.startsWith("--") && !rest[i - 1]?.startsWith("--"));

const configPath = resolve(flag("--config") ?? "roundtrip.config.json");
if (!existsSync(configPath)) {
  console.error(`No config at ${configPath}. Copy roundtrip.config.example.json and fill it in.`);
  process.exit(1);
}
const config = JSON.parse(readFileSync(configPath, "utf8"));
const base = dirname(configPath);
const stateDir = resolve(base, config.stateDir ?? ".roundtrip");
const casesDir = resolve(base, config.casesDir ?? "cases");
const appRoot = resolve(base, config.appRoot ?? ".");

const casePath = (id) => join(stateDir, id, "case.json");
const load = (id) => JSON.parse(readFileSync(casePath(id), "utf8"));
const save = (c) => (mkdirSync(join(stateDir, c.id), { recursive: true }), writeFileSync(casePath(c.id), JSON.stringify(c, null, 2)));
const all = () => (existsSync(stateDir) ? readdirSync(stateDir).filter((id) => existsSync(casePath(id))).map(load) : []);
const pick = () => (positional ? [load(positional)] : all());
const asc = () => connect(loadCredentials(config.credentials));

async function intake() {
  const api = asc();
  const items = await listFeedback(api, await appId(api, config.bundleId));
  let added = 0;
  for (const item of items) {
    if (existsSync(casePath(item.id))) continue;
    const dir = join(stateDir, item.id);
    mkdirSync(dir, { recursive: true });
    const files = [];
    if (item.kind === "crash") {
      const log = await crashLog(api, item.id);
      if (log) files.push((writeFileSync(join(dir, "crash.log"), log), "crash.log"));
    }
    for (const [n, url] of item.screenshotUrls.entries()) {
      const res = await fetch(url);
      if (!res.ok) continue;
      const bytes = Buffer.from(await res.arrayBuffer());
      const name = `screenshot-${n + 1}.${bytes[0] === 0x89 ? "png" : "jpg"}`;
      files.push((writeFileSync(join(dir, name), bytes), name));
    }
    // Apple's image links are signed and expire; the saved files are the record.
    const { screenshotUrls, ...rest } = item;
    save({ ...rest, files, status: "new" });
    added++;
  }
  console.log(`${items.length} report(s) at Apple, ${added} new.`);
}

// Two readers, one gate. With --card, an agent that looked at the screenshot
// supplies the card; otherwise the Claude API reads it. Either way the card
// must fit the schema, and the same grounding and policy decide what happens.
async function readScreenshots(c, client) {
  if (flag("--card")) return { status: "ok", card: checkCard(JSON.parse(readFileSync(flag("--card"), "utf8"))), reader: "agent" };
  const images = c.files.filter((f) => f.startsWith("screenshot-")).map((f) => readFileSync(join(stateDir, c.id, f)));
  return { ...(await understand({ images, comment: c.comment, device: c.device, os: c.os }, { client, model: config.model })), reader: "api" };
}

async function read() {
  if (flag("--card") && !positional) throw new Error("--card needs the id of the one report it describes.");
  const client = flag("--card") ? null : new Anthropic();
  for (const c of pick().filter((c) => positional || c.status === "new")) {
    if (c.kind === "crash") {
      c.decision = decide({ kind: "crash", hasLog: c.files.includes("crash.log") });
    } else {
      const result = await readScreenshots(c, client);
      c.reading = result.status;
      c.reader = result.reader;
      c.card = result.card;
      c.grounding = c.card ? ground(c.card.visible_text, { root: appRoot, dirs: config.sourceDirs }) : null;
      c.decision = decide({ kind: "screenshot", card: c.card, grounding: c.grounding });
    }
    c.status = c.decision.action;
    save(c);
    console.log(`${c.id}  ${c.status.padEnd(16)} ${c.card?.one_line ?? c.kind}\n${" ".repeat(c.id.length + 2)}${c.decision.reasons.join("; ")}`);
  }
}

function list() {
  for (const c of all().sort((a, b) => (a.createdDate ?? "").localeCompare(b.createdDate ?? ""))) {
    console.log(`${c.id}  ${c.status.padEnd(16)} build ${String(c.build ?? "?").padEnd(4)} ${c.card?.one_line ?? c.comment ?? c.kind}`);
  }
}

function fixed() {
  const c = load(positional);
  const commit = flag("--commit");
  const cause = flag("--cause");
  if (!commit || !cause) throw new Error("fixed needs --commit and --cause: a fix nobody can explain is not recorded as one.");
  c.fix = { commit, cause, build: flag("--build") ?? null, guard: flag("--guard") ?? null };
  c.status = "fixed";
  save(c);
  console.log(`${c.id} recorded as fixed in ${commit}.`);
}

function writeCases() {
  mkdirSync(casesDir, { recursive: true });
  for (const c of pick()) {
    const file = join(casesDir, `${(c.createdDate ?? "undated").slice(0, 10)}-${c.id}.md`);
    writeFileSync(file, renderCase(c));
    console.log(file);
  }
}

async function note() {
  const build = flag("--build");
  if (!build) throw new Error("note needs --build <number>.");
  const pending = all().filter((c) => c.status === "fixed" && !c.announcedIn);
  const text = composeWhatToTest(pending.map((c) => ({ status: c.status, one_line: c.card?.one_line ?? "A crash was fixed", createdDate: c.createdDate, build: c.build })));
  if (!text) return console.log("Nothing fixed is waiting to be announced.");
  console.log(text);
  if (!has("--write")) return console.log(`\n(dry run — add --write to publish this as build ${build}'s "What to Test")`);
  const api = asc();
  const locales = await publishWhatToTest(api, await appId(api, config.bundleId), build, text);
  for (const c of pending) save({ ...c, announcedIn: build });
  console.log(`\nPublished to build ${build} (${locales.join(", ")}).`);
}

const commands = { intake, read, list, fixed, case: writeCases, note };
if (!commands[command]) {
  console.error(`Usage: roundtrip <${Object.keys(commands).join("|")}> [--config file]`);
  process.exit(1);
}
try {
  await commands[command]();
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
