/**
 * @fileoverview Strict CLI audit runner for Function Anatomy Initiative (FNA-01 / FNA-22).
 * Usage:
 *   pnpm check:anatomy
 *   pnpm check:anatomy --json
 */
import {
  ANATOMY_THRESHOLDS,
  isAnatomyViolation,
  scanProductionFunctionAnatomy,
  summarizeByModule,
  type ModuleAnatomySummary,
} from '../tests/architecture/function-anatomy-scanner.js';
import { collectProductionSourceFiles } from '../tests/architecture/source-scanner.js';

function printSummaryTable(
  summaries: readonly ModuleAnatomySummary[],
  totalViolations: number
): void {
  console.table(
    summaries.map((row) => ({
      module: row.module,
      files: row.files,
      fns: row.functions,
      '>30L': row.over30,
      '>40L': row.over40,
      '>3p': row.over3Params,
      '>2n': row.over2Nesting,
      '>10cc': row.over10Complexity,
      noRet: row.missingExportedReturnType,
      gated: row.violations,
      maxL: row.maxLength,
    }))
  );
  console.log(`Total gated function-anatomy violations: ${totalViolations}`);
}

function main(): void {
  const isJson = process.argv.slice(2).includes('--json');
  const sourceFiles = collectProductionSourceFiles();
  const metrics = scanProductionFunctionAnatomy(sourceFiles);
  const violations = metrics.filter(isAnatomyViolation);
  const summaries = summarizeByModule(metrics, sourceFiles);

  if (isJson) {
    console.log(
      JSON.stringify(
        { thresholds: ANATOMY_THRESHOLDS, summaries, violations },
        null,
        2
      )
    );
  } else {
    printSummaryTable(summaries, violations.length);
  }

  if (violations.length > 0) {
    process.exitCode = 1;
  }
}

main();
