// The Eval harness (issue #12): runs the real extraction pipeline - the same
// extractDocument + createHaikuModelClient used by /api/extract - over the labelled Eval
// Documents in eval/documents/, scores the result against eval/documents/ground-truth.json
// with the pure scorer in eval/score.ts, and prints field accuracy, mismatch detection, and
// flag rate.
//
// Run manually: `npm run eval` (optionally `npm run eval -- --limit=5` while developing, to
// avoid spending on the full set). Requires ANTHROPIC_API_KEY. Deliberately not wired into
// ci.yml - it calls the real, paid Haiku API, which CI must never do on every push.
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { extractDocument, ModelCallError } from "../src/domain/extraction/extract";
import { createHaikuModelClient } from "../src/domain/extraction/haikuModelClient";
import { aggregateScores, scoreDocument, SCORED_FIELD_NAMES } from "./score";
import type { EvalGroundTruth } from "./score";

const documentsDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "documents");

function parseLimit(argv: string[]): number | null {
  const flag = argv.find((arg) => arg.startsWith("--limit="));
  if (!flag) return null;
  const value = Number(flag.slice("--limit=".length));
  return Number.isFinite(value) && value > 0 ? value : null;
}

function formatPercent(fraction: number): string {
  return `${(fraction * 100).toFixed(1)}%`;
}

async function loadGroundTruths(limit: number | null): Promise<EvalGroundTruth[]> {
  const raw = await readFile(path.join(documentsDir, "ground-truth.json"), "utf8");
  const groundTruths: EvalGroundTruth[] = JSON.parse(raw);
  const files = new Set(await readdir(documentsDir));
  for (const { fileName } of groundTruths) {
    if (!files.has(fileName)) {
      throw new Error(`ground-truth.json references a missing Document: ${fileName}`);
    }
  }
  return limit === null ? groundTruths : groundTruths.slice(0, limit);
}

async function main(): Promise<void> {
  if (!process.env.ANTHROPIC_API_KEY) {
    console.error("ANTHROPIC_API_KEY is not set. The Eval harness calls the real Haiku API.");
    process.exitCode = 1;
    return;
  }

  const groundTruths = await loadGroundTruths(parseLimit(process.argv.slice(2)));
  const modelClient = createHaikuModelClient();

  const scores = [];
  const perDocumentMs: number[] = [];

  for (const groundTruth of groundTruths) {
    const data = await readFile(path.join(documentsDir, groundTruth.fileName));
    const startedAt = performance.now();

    try {
      const outcome = await extractDocument(modelClient, {
        data: data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
        mimeType: groundTruth.mimeType,
      });
      perDocumentMs.push(performance.now() - startedAt);
      scores.push(scoreDocument(groundTruth, outcome));
    } catch (error) {
      perDocumentMs.push(performance.now() - startedAt);
      const reason = error instanceof ModelCallError ? error.cause : error;
      console.error(`${groundTruth.fileName}: extraction threw`, reason);
      scores.push(scoreDocument(groundTruth, { status: "Failed", fields: null, flags: [] }));
    }

    console.log(`  ${groundTruth.fileName} -> ${scores[scores.length - 1].status}`);
  }

  const report = aggregateScores(scores);
  const totalMs = perDocumentMs.reduce((sum, ms) => sum + ms, 0);

  console.log("\nEval report");
  console.log("===========");
  console.log(`Documents run: ${report.documentCount}`);
  console.log(
    `Overall field accuracy (over ${report.readableDocumentCount} readable Documents): ${formatPercent(report.overallFieldAccuracy)}`,
  );
  for (const name of SCORED_FIELD_NAMES) {
    console.log(`  ${name}: ${formatPercent(report.fieldAccuracy[name])}`);
  }
  console.log(
    `Mismatch detection rate (Documents with an injected arithmetic defect): ${formatPercent(report.mismatchDetectionRate)}`,
  );
  console.log(`Flag rate (Documents resolved as Flagged or Failed): ${formatPercent(report.flagRate)}`);
  console.log(
    `Unreadable capture rejection rate (degraded_capture Documents correctly resolved Failed): ${formatPercent(report.unreadableCaptureRejectionRate)} (${report.unreadableCaptureRejectedCount}/${report.unreadableCaptureCount})`,
  );
  console.log(
    `Time: ${(totalMs / 1000).toFixed(1)}s total, ${(totalMs / perDocumentMs.length / 1000).toFixed(1)}s/Document average`,
  );
}

main();
