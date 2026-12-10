// Enforces GLOSSARY.md's "_Avoid_" lists mechanically, so a term the glossary explicitly
// says not to use (e.g. "fixtures" for the labelled Eval set) is caught by `npm run lint`
// instead of only surfacing in a later code review.
//
// Several avoided terms collide with real, unavoidable vocabulary already in the tracked
// tree: "File" is also the actual Web API type (`new File()`, `instanceof File`), and
// "error"/"session"/"job"/"parsing"/"upload" are ordinary English words used throughout for
// concepts the glossary isn't talking about (a thrown JS Error, a browser session, parsing a
// money string). A blind grep would fail on day one. Instead, today's legitimate matches are
// grandfathered into scripts/glossary-avoid-baseline.json (regenerate it with
// `node scripts/check-glossary-avoid.mjs --write-baseline` when a new legitimate match is
// added deliberately); this script only fails on matches NOT already in that baseline - i.e.
// a genuinely new use of an avoided term, which is exactly what should block a merge.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const baselinePath = path.join(repoRoot, "scripts", "glossary-avoid-baseline.json");

const BINARY_EXTENSIONS = new Set([
  ".pdf",
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".ico",
  ".woff",
  ".woff2",
]);

const EXCLUDED_FILES = new Set([
  "GLOSSARY.md", // the canonical source of the avoid-lists; exempt by definition.
  "package-lock.json",
  "scripts/check-glossary-avoid.mjs", // this file's own header comment discusses the terms.
  "scripts/glossary-avoid-baseline.json",
]);

function parseAvoidTerms(glossaryText) {
  const terms = [];
  const blocks = glossaryText.split(/\n\n+/);
  let currentHeading = null;

  for (const block of blocks) {
    const headingMatch = block.match(/^\*\*(.+?)\*\*:/);
    if (headingMatch) currentHeading = headingMatch[1];

    const avoidMatch = block.match(/_Avoid_:\s*(.+)/);
    if (!avoidMatch) continue;

    // Strip parenthetical notes (e.g. "File, upload (as a noun for the thing itself)") before
    // splitting on commas, since the notes themselves may contain commas.
    const withoutNotes = avoidMatch[1].replace(/\([^)]*\)/g, "");
    for (const rawTerm of withoutNotes.split(",")) {
      const term = rawTerm.trim();
      if (term) terms.push({ term, heading: currentHeading ?? "(unknown entry)" });
    }
  }

  return terms;
}

function escapeForRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function listTrackedFiles() {
  const output = execFileSync("git", ["ls-files"], { cwd: repoRoot, encoding: "utf8" });
  return output
    .split("\n")
    .filter(Boolean)
    .filter((file) => !BINARY_EXTENSIONS.has(path.extname(file)))
    .filter((file) => !EXCLUDED_FILES.has(file));
}

function findMatches(avoidTerms, files) {
  const findings = [];

  for (const file of files) {
    let text;
    try {
      text = readFileSync(path.join(repoRoot, file), "utf8");
    } catch {
      continue; // e.g. a tracked symlink or a file deleted since `git ls-files` ran.
    }

    const lines = text.split("\n");
    for (const { term, heading } of avoidTerms) {
      const pattern = new RegExp(`\\b${escapeForRegex(term)}\\b`, "i");
      lines.forEach((lineText, index) => {
        if (pattern.test(lineText)) {
          findings.push({ file, line: index + 1, term, heading, lineText: lineText.trim() });
        }
      });
    }
  }

  return findings;
}

function fingerprint(finding) {
  // Strip trailing list/statement punctuation so an edit to a *different* line in the same
  // array or argument list - which can add or remove a trailing comma/semicolon on this one -
  // doesn't invalidate an otherwise-unchanged baselined match.
  const normalizedLineText = finding.lineText.replace(/[,;]+$/, "");
  return `${finding.file}::${finding.term.toLowerCase()}::${normalizedLineText}`;
}

function loadBaseline() {
  try {
    return new Set(JSON.parse(readFileSync(baselinePath, "utf8")));
  } catch {
    return new Set();
  }
}

function main() {
  const glossaryText = readFileSync(path.join(repoRoot, "GLOSSARY.md"), "utf8");
  const avoidTerms = parseAvoidTerms(glossaryText);
  const files = listTrackedFiles();
  const findings = findMatches(avoidTerms, files);

  if (process.argv.includes("--write-baseline")) {
    const fingerprints = [...new Set(findings.map(fingerprint))].sort();
    writeFileSync(baselinePath, JSON.stringify(fingerprints, null, 2) + "\n");
    console.log(`Wrote ${fingerprints.length} baseline entries to ${baselinePath}`);
    return;
  }

  const baseline = loadBaseline();
  const newFindings = findings.filter((finding) => !baseline.has(fingerprint(finding)));

  if (newFindings.length === 0) {
    console.log(`glossary-avoid: no new uses of an avoided term (${baseline.size} baselined).`);
    return;
  }

  console.error("glossary-avoid: found a term GLOSSARY.md says to avoid:\n");
  for (const finding of newFindings) {
    console.error(`  ${finding.file}:${finding.line}  "${finding.term}" (avoided by "${finding.heading}")`);
    console.error(`    ${finding.lineText}`);
  }
  console.error(
    "\nUse the glossary's preferred term instead, or - if this is a deliberate, legitimate\n" +
      "use (e.g. a real Web API name), regenerate the baseline:\n" +
      "  node scripts/check-glossary-avoid.mjs --write-baseline",
  );
  process.exitCode = 1;
}

main();
