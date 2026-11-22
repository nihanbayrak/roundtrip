// The demo's page: one section per report, showing what the tester saw, where
// that screen is in the code, which build they ran, and what was decided and
// why. Static HTML with everything inline, so it opens offline and makes no
// outside request. Every piece of text from a report is escaped.

const LABEL = {
  fix: "Fix automatically",
  "ask-human": "Needs a person",
  "product-decision": "Owner's decision",
  "no-action": "No action",
  quarantine: "Quarantined",
};
const TONE = { fix: "fix", "ask-human": "person", "product-decision": "owner", "no-action": "none", quarantine: "person" };

// Every attribute on this page is double-quoted, so these four are enough.
const esc = (s = "") => String(s).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const pct = (v, of) => `${((v / of) * 100).toFixed(2)}%`;

const CSS = `
:root{--ground:#0B3B2E;--mid:#4FA383;--pale:#D3F2E4;--ink:#1B1F1D;--muted:#5F6B66;--line:#E2E7E4}
*{box-sizing:border-box}body{margin:0;background:#F6F7F5;color:var(--ink);font:15px/1.55 -apple-system,system-ui,"Segoe UI",sans-serif}
header{background:var(--ground);color:var(--pale);padding:40px 24px 34px}
header .in,main{max-width:1040px;margin:0 auto}
h1{margin:0 0 6px;font:600 15px/1 ui-monospace,"JetBrains Mono",monospace;letter-spacing:.3px;color:var(--mid)}
header p{margin:0;font:italic 300 26px/1.35 Georgia,serif;max-width:760px}
header .note{margin-top:14px;font:13px/1.5 system-ui;color:var(--mid)}
main{padding:8px 24px 60px}
section{display:grid;grid-template-columns:260px 1fr;gap:28px;background:#fff;border:1px solid var(--line);border-radius:14px;padding:22px;margin:22px 0}
@media (max-width:760px){section{grid-template-columns:1fr}}
.shot{position:relative;align-self:start;border-radius:22px;overflow:hidden;border:1px solid var(--line)}
.shot img{display:block;width:100%}
.box{position:absolute;border:2px solid var(--mid);background:rgba(79,163,131,.14);border-radius:4px}
.noshot{border:1px dashed var(--line);border-radius:14px;padding:20px;color:var(--muted);font-size:13px}
h2{margin:0 0 10px;font-size:19px}
.k{font:600 11px/1 system-ui;letter-spacing:.7px;text-transform:uppercase;color:var(--muted);margin:16px 0 6px}
blockquote{margin:0;padding:8px 12px;border-left:3px solid var(--mid);background:#F3F7F5;font-style:italic}
dl{margin:0;display:grid;grid-template-columns:120px 1fr;gap:4px 12px;font-size:14px}dt{color:var(--muted)}dd{margin:0}
code,pre{font:12.5px/1.5 ui-monospace,"JetBrains Mono",monospace}
.src{margin:0;padding:0;list-style:none}.src li{padding:3px 0;border-bottom:1px solid var(--line)}.src b{color:var(--ground)}
.build{padding:10px 12px;border-radius:10px;background:#FFF7E6;border:1px solid #F1DDB0}
pre.diff{margin:8px 0 0;padding:10px;background:#1B1F1D;color:#E6ECE9;border-radius:8px;overflow:auto}
.decision{display:inline-block;padding:6px 12px;border-radius:999px;font-weight:600;font-size:14px}
.fix{background:var(--ground);color:var(--pale)}.owner{background:#E9E4FB;color:#3B2A8C}.person{background:#FDECEC;color:#9B1C1C}.none{background:#EEE;color:#444}
ul.reasons{margin:8px 0 0;padding-left:18px}
details{margin-top:16px}summary{cursor:pointer;color:var(--muted);font-size:13px}details pre{white-space:pre-wrap;background:#F3F5F4;padding:12px;border-radius:8px}
.end{background:var(--ground);color:var(--pale);border-radius:14px;padding:22px 24px;font-size:16px}
.end b{color:#fff}`;

function shot(e) {
  if (!e.screenshotDataUri) return `<div class="noshot">No screenshot for this case.</div>`;
  const boxes = (e.boxes ?? [])
    .filter(() => e.imageSize)
    .map((b) => `<span class="box" title="${esc(b.text)}" style="left:${pct(b.x, e.imageSize.w)};top:${pct(b.y, e.imageSize.h)};width:${pct(b.w, e.imageSize.w)};height:${pct(b.h, e.imageSize.h)}"></span>`)
    .join("");
  return `<div class="shot"><img src="${e.screenshotDataUri}" alt="The tester's screenshot">${boxes}</div>`;
}

function builds(e) {
  if (!e.builds) return "";
  const { testerBuild, currentBuild, changedSinceBuild } = e.builds;
  const line = changedSinceBuild
    ? `Present in build ${esc(testerBuild)} · changed before build ${esc(currentBuild)}`
    : `Present in build ${esc(testerBuild)} · unchanged in build ${esc(currentBuild)}`;
  const diff = e.buildDiff ? `<pre class="diff">${esc(e.buildDiff)}</pre>` : "";
  return `<div class="k">Which build the tester ran</div><div class="build">${line}${diff}</div>`;
}

function section(e) {
  const c = e.card;
  const read = c
    ? `<dl><dt>Screen</dt><dd>${esc(c.screen)}</dd><dt>Trying to</dt><dd>${esc(c.tester_goal)}</dd><dt>What went wrong</dt><dd>${esc(c.observed_problem)}</dd><dt>Kind</dt><dd>${esc(c.kind.replaceAll("_", " "))} · ${esc(c.confidence)} confidence</dd></dl>`
    : `<p>The screenshot could not be read.</p>`;
  const src = e.sourceLines?.length
    ? `<ul class="src">${e.sourceLines.map((l) => `<li><b>${esc(l.file)}:${l.line}</b> <code>${esc(l.text.trim())}</code></li>`).join("")}</ul>`
    : `<p>None of the screen's text was found in the code.</p>`;
  const action = e.decision.action;
  return `<section>
${shot(e)}
<div>
<h2>${esc(e.title)}</h2>
<div class="k">The tester wrote</div><blockquote>${esc(e.comment || "(no comment)")}</blockquote>
<div class="k">How the screenshot was read${e.fictional ? " (card written by an agent, fictional case)" : ""}</div>${read}
<div class="k">Where that screen is in the code</div>${src}
${builds(e)}
<div class="k">Decision</div><span class="decision ${TONE[action] ?? "none"}">${esc(LABEL[action] ?? action)}</span>
<ul class="reasons">${e.decision.reasons.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>
<details><summary>The case file Roundtrip writes</summary><pre>${esc(e.caseFile)}</pre></details>
</div>
</section>`;
}

export function renderReport(entries, { note = "" } = {}) {
  const outcomes = [...new Set(entries.map((e) => LABEL[e.decision.action] ?? e.decision.action))];
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Roundtrip demo</title><style>${CSS}</style>
<header><div class="in"><h1>roundtrip · demo</h1>
<p>The same "it doesn't work" can need a different response. Here is why each report gets the one it gets.</p>
<div class="note">Fictional app and testers. The pipeline is Roundtrip's real code; only the report cards were pre-written, as a coding agent would write them from each screenshot.${note ? ` ${esc(note)}` : ""}</div></div></header>
<main>${entries.map(section).join("\n")}
<div class="end">${entries.length} reports, <b>${outcomes.length} different outcomes</b>: ${outcomes.map(esc).join(" · ")}. A fix only happens when the reading is grounded in the code, on the build the tester ran, and the problem is engineering's to solve.</div>
</main></html>`;
}
