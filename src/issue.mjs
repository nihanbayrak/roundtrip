// A case as a GitHub issue, for teams that track work there. The body is the
// case file. Testers' words travel inside it, so anything GitHub would act on
// is neutralised first: an @mention in a comment must not page a stranger, and
// a #123 must not cross-link an unrelated issue.
import { renderCase } from "./casefile.mjs";

const ZWJ = "‍";

/** Text safe to post: mentions and issue references no longer resolve. */
export const defang = (s) => s.replace(/@(?=[A-Za-z0-9-])/g, `@${ZWJ}`).replace(/#(?=\d)/g, `#${ZWJ}`);

const KIND = { screenshot: "screenshot report", crash: "crash" };

export function issueTitle(c) {
  const what = (["fix", "fixed"].includes(c.status) && c.card?.one_line) || c.card?.observed_problem || c.comment || KIND[c.kind] || "report";
  const one = defang(what.replace(/\s+/g, " ").trim());
  return `TestFlight: ${one.length > 90 ? `${one.slice(0, 89)}…` : one}`;
}

export function issueBody(c) {
  return [
    defang(renderCase(c)),
    "---",
    `_Filed by [Roundtrip](https://github.com/nihanbayrak/roundtrip) from TestFlight report \`${c.id}\`. ` +
      "Screenshots stay on the machine that took them in: Apple's links expire, and they are the tester's._",
  ].join("\n");
}
