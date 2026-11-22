// Grounding: the strings a model says it read off the screenshot are searched
// for in the app's source. A reading that matches nothing is not trusted, and
// a match tells the fixer which file the tester was looking at.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const SKIP_DIRS = new Set(["node_modules", ".git", "dist", "build", "ios", "android", ".expo", "__tests__"]);
const SOURCE = /\.(tsx?|jsx?|mjs|swift|kt|dart|vue|svelte|json|strings|xml)$/;
// Shorter than this and a match proves nothing: "Back", "Milk", "OK".
const MIN_LENGTH = 8;

export const normalize = (s) =>
  s
    .toLowerCase()
    .replaceAll("…", "...")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, " ")
    .trim();

function* sourceFiles(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* sourceFiles(path);
    else if (SOURCE.test(name)) yield path;
  }
}

export function ground(visibleText, { root, dirs }) {
  const wanted = visibleText.filter((t) => normalize(t).length >= MIN_LENGTH);
  // Every file that holds any of the text, with what it holds and where.
  const byFile = new Map();
  for (const dir of dirs) {
    for (const file of sourceFiles(join(root, dir))) {
      const lines = readFileSync(file, "utf8").split("\n").map(normalize);
      for (const text of wanted) {
        const line = lines.findIndex((l) => l.includes(normalize(text)));
        if (line === -1) continue;
        const name = relative(root, file);
        byFile.set(name, [...(byFile.get(name) ?? []), { text, file: name, line: line + 1 }]);
      }
    }
  }
  // A title can be repeated on a link elsewhere; the screen itself is the file
  // that holds the most of what the tester saw. A tie claims nothing.
  const ranked = [...byFile.entries()].sort((a, b) => b[1].length - a[1].length);
  const screenFile = ranked.length && (ranked.length === 1 || ranked[0][1].length > ranked[1][1].length) ? ranked[0][0] : null;

  const found = [];
  for (const text of wanted) {
    const hits = ranked.flatMap(([, matches]) => matches).filter((m) => m.text === text);
    const best = hits.find((m) => m.file === screenFile) ?? hits[0];
    if (best) found.push(best);
  }
  const located = new Set(found.map((f) => f.text));
  return { found, missing: visibleText.filter((t) => !located.has(t)), grounded: found.length > 0, screenFile };
}
