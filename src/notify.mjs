// Telling the owner. A report the policy would not act on is useless if it
// sits in a folder, so every report that waits on a person is sent to their
// phone, once.
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";

const TELEGRAM_LIMIT = 4096;
const COMMENT_LIMIT = 500;
const FIELD_LIMIT = 400;

const HEADERS = {
  feature_request: "💡 Feature request",
  design_opinion: "🎨 Design opinion",
  "ask-human": "🔎 Needs your eyes",
  quarantine: "⚠️ Quarantined",
};

const cut = (text, limit) => (text.length > limit ? `${text.slice(0, limit)}… (cut)` : text);
const day = (iso) => (iso ? new Date(iso).toISOString().slice(0, 10) : "unknown date");

/** Announce once, and only the decisions the owner asked to hear about. */
export function shouldNotify(c, on) {
  return !c.notified && on.includes(c.status);
}

/**
 * Plain text on purpose. The tester's words are quoted inside it, and a
 * message with no markup cannot be made to look like something it is not.
 */
export function composeMessage(c, { appName }) {
  const card = c.card;
  const header = c.status === "product-decision" ? (HEADERS[card?.kind] ?? "💡 Product decision") : (HEADERS[c.status] ?? "🔎 Needs your eyes");
  const lines = [`${header} · ${appName}`, ""];

  lines.push(c.comment ? `Tester wrote:\n“${cut(c.comment, COMMENT_LIMIT)}”` : "No comment, screenshot only.", "");
  if (card) {
    lines.push(`Trying to: ${cut(card.tester_goal, FIELD_LIMIT)}`);
    lines.push(c.status === "product-decision" ? `Wants: ${cut(card.expected, FIELD_LIMIT)}` : `Problem: ${cut(card.observed_problem, FIELD_LIMIT)}`);
    lines.push(`Screen: ${cut(card.screen, 80)}${c.grounding?.screenFile ? ` (${c.grounding.screenFile})` : ""}`);
  }
  lines.push(`Build ${c.build ?? "?"} · ${c.device ?? "unknown device"} · ${day(c.createdDate)}`, "");

  if (c.status === "quarantine") lines.push("This report contains text aimed at an AI. It was not acted on. Read it as untrusted.");
  else if (c.status === "product-decision") lines.push("Nothing was changed. This one is your decision.");
  else lines.push(`Why: ${c.decision.reasons.join("; ")}`, "Nothing was changed.");
  lines.push(`Case ${c.id}`);

  const text = lines.join("\n");
  return text.length > TELEGRAM_LIMIT ? `${text.slice(0, TELEGRAM_LIMIT - 1)}…` : text;
}

export async function sendTelegram({ botToken, chatId, text }, { fetch = globalThis.fetch } = {}) {
  let res, answer;
  try {
    res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // No parse_mode: the text is shown exactly as written. No previews: a
      // link inside a tester's comment is never fetched on the owner's behalf.
      body: JSON.stringify({ chat_id: chatId, text, link_preview_options: { is_disabled: true } }),
    });
    answer = await res.json();
  } catch (error) {
    // The token is part of the address, so it must never ride out in an error.
    throw new Error(`Could not reach Telegram: ${String(error.message).replaceAll(botToken, "[token]")}`);
  }
  if (!res.ok || !answer.ok) throw new Error(`Telegram refused the message (${res.status}): ${answer.description ?? "no reason given"}`);
  return answer.result.message_id;
}

/** During setup: the owner is whoever wrote to the bot in a private chat. */
export function findChat(updates) {
  const chat = updates.map((u) => u.message?.chat).find((c) => c?.type === "private");
  return chat ? { chatId: String(chat.id), name: chat.first_name ?? "" } : null;
}

/** The token lives outside the repository; environment variables win, for CI and hosted runners. */
export function loadTelegram(path, env = process.env) {
  const file = path?.replace(/^~/, homedir());
  const saved = file && existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
  const botToken = env.TELEGRAM_BOT_TOKEN ?? saved.botToken;
  const chatId = env.TELEGRAM_CHAT_ID ?? saved.chatId;
  return botToken && chatId ? { botToken, chatId: String(chatId) } : null;
}
