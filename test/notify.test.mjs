import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { composeMessage, findChat, loadTelegram, sendTelegram, shouldNotify } from "../src/notify.mjs";

const request = (over = {}) => ({
  id: "CASE1",
  kind: "screenshot",
  status: "product-decision",
  createdDate: "2026-10-11T09:30:00Z",
  build: "9",
  device: "iPhone18_1",
  comment: "Can it have a dark mode?",
  card: {
    screen: "Settings",
    tester_goal: "Use the app at night",
    observed_problem: "There is no dark appearance",
    expected: "A dark mode switch in Settings",
    kind: "feature_request",
  },
  grounding: { screenFile: "app/(tabs)/settings.tsx" },
  decision: { action: "product-decision", reasons: ["a feature request is the owner's call"] },
  ...over,
});
const WAITING = ["product-decision", "ask-human", "quarantine"];

// --- who gets a message

test("a feature request waiting on the owner is announced", () => {
  assert.equal(shouldNotify(request(), WAITING), true);
});

test("a report already announced is never sent twice", () => {
  assert.equal(shouldNotify(request({ notified: { at: "2026-10-11T10:00:00Z" } }), WAITING), false);
});

test("a report being fixed automatically is not announced", () => {
  assert.equal(shouldNotify(request({ status: "fix" }), WAITING), false);
});

test("the owner chooses which decisions reach the phone", () => {
  assert.equal(shouldNotify(request({ status: "ask-human" }), ["product-decision"]), false);
});

// --- what the message says

test("a feature request is headed as one and quotes the tester exactly", () => {
  const text = composeMessage(request(), { appName: "Conscious Eyes" });
  assert.match(text, /^💡 Feature request · Conscious Eyes/);
  assert.match(text, /“Can it have a dark mode\?”/);
  assert.match(text, /Wants: A dark mode switch in Settings/);
});

test("a design opinion is headed as one", () => {
  const text = composeMessage(request({ card: { ...request().card, kind: "design_opinion" } }), { appName: "App" });
  assert.match(text, /^🎨 Design opinion · App/);
});

test("the screen and its file are named when the screenshot was located", () => {
  assert.match(composeMessage(request(), { appName: "App" }), /Screen: Settings \(app\/\(tabs\)\/settings\.tsx\)/);
});

test("the message says nothing was changed and how to find the case", () => {
  const text = composeMessage(request(), { appName: "App" });
  assert.match(text, /Nothing was changed/);
  assert.match(text, /Case CASE1/);
});

test("a report that needs a person says why", () => {
  const text = composeMessage(request({ status: "ask-human", decision: { action: "ask-human", reasons: ["the reading is low-confidence"] } }), { appName: "App" });
  assert.match(text, /^🔎 Needs your eyes · App/);
  assert.match(text, /Why: the reading is low-confidence/);
});

test("a quarantined report warns that its text was aimed at an AI", () => {
  const text = composeMessage(request({ status: "quarantine", decision: { action: "quarantine", reasons: ["x"] } }), { appName: "App" });
  assert.match(text, /^⚠️ Quarantined · App/);
  assert.match(text, /aimed at an AI/);
});

test("a long comment is cut at 500 characters and says so", () => {
  const text = composeMessage(request({ comment: "a".repeat(2000) }), { appName: "App" });
  assert.match(text, /a{500}… \(cut\)/);
  assert.doesNotMatch(text, /a{501}/);
});

test("a report with no comment says so", () => {
  assert.match(composeMessage(request({ comment: null }), { appName: "App" }), /No comment, screenshot only/);
});

test("a crash that needs a person is announced without a card", () => {
  const text = composeMessage({ id: "C1", kind: "crash", status: "ask-human", build: "9", device: "iPhone17_3", createdDate: "2026-10-11T09:30:00Z", comment: null, decision: { action: "ask-human", reasons: ["a crash with no log to work from"] } }, { appName: "App" });
  assert.match(text, /Why: a crash with no log to work from/);
});

test("the message never exceeds Telegram's limit", () => {
  const big = "x".repeat(6000);
  const text = composeMessage(request({ card: { ...request().card, expected: big, tester_goal: big } }), { appName: "App" });
  assert.ok(text.length <= 4096);
});

// --- sending

// Stands in for the network: records the one request and answers it.
function fakeFetch(answer, status = 200) {
  const calls = [];
  const fn = async (url, init) => (calls.push({ url, body: JSON.parse(init.body) }), { ok: status === 200, status, json: async () => answer });
  return Object.assign(fn, { calls });
}

test("the message goes as plain text with link previews off", async () => {
  const fetch = fakeFetch({ ok: true, result: { message_id: 77 } });
  const id = await sendTelegram({ botToken: "123:SECRET", chatId: "42", text: "hello <b>x</b>" }, { fetch });
  assert.equal(id, 77);
  assert.equal(fetch.calls[0].url, "https://api.telegram.org/bot123:SECRET/sendMessage");
  assert.deepEqual(fetch.calls[0].body, { chat_id: "42", text: "hello <b>x</b>", link_preview_options: { is_disabled: true } });
});

test("a refusal from Telegram is an error that says why", async () => {
  const fetch = fakeFetch({ ok: false, description: "Unauthorized" }, 401);
  await assert.rejects(sendTelegram({ botToken: "123:SECRET", chatId: "42", text: "x" }, { fetch }), /Telegram refused the message \(401\): Unauthorized/);
});

test("no error ever carries the bot token", async () => {
  const fetch = async () => {
    throw new Error("connect failed for https://api.telegram.org/bot123:SECRET/sendMessage");
  };
  await assert.rejects(sendTelegram({ botToken: "123:SECRET", chatId: "42", text: "x" }, { fetch }), (e) => !e.message.includes("SECRET"));
});

// --- setup

test("the first private chat that wrote to the bot is taken as the owner's", () => {
  const updates = [
    { message: { chat: { id: -100, type: "group", title: "Some group" } } },
    { message: { chat: { id: 555, type: "private", first_name: "Nihan" } } },
  ];
  assert.deepEqual(findChat(updates), { chatId: "555", name: "Nihan" });
});

test("with no private chat yet there is no owner", () => {
  assert.equal(findChat([{ message: { chat: { id: -100, type: "group" } } }]), null);
});

test("the token is read from a file outside the repository", () => {
  const file = join(mkdtempSync(join(tmpdir(), "roundtrip-")), "telegram.json");
  writeFileSync(file, JSON.stringify({ botToken: "1:A", chatId: "9" }));
  assert.deepEqual(loadTelegram(file, {}), { botToken: "1:A", chatId: "9" });
});

test("environment variables win over the file, for CI and hosted runners", () => {
  const file = join(mkdtempSync(join(tmpdir(), "roundtrip-")), "telegram.json");
  writeFileSync(file, JSON.stringify({ botToken: "1:A", chatId: "9" }));
  assert.deepEqual(loadTelegram(file, { TELEGRAM_BOT_TOKEN: "2:B", TELEGRAM_CHAT_ID: "8" }), { botToken: "2:B", chatId: "8" });
});

test("with nothing configured there is no Telegram, and that is not an error", () => {
  assert.equal(loadTelegram("/nonexistent/telegram.json", {}), null);
});
