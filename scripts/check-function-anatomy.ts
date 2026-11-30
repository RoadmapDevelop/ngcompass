/**
 * @fileoverview CLI audit runner for Function Anatomy Initiative (FNA-01).
 * Usage:
 *   pnpm check:anatomy
 *   pnpm check:anatomy --json
 *   pnpm check:anatomy -- --seed-manifest
 */
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ANATOMY_THRESHOLDS,
  isAnatomyViolation,
  scanProductionFunctionAnatomy,
  summarizeByModule,
  type FunctionMetrics,
  type ModuleAnatomySummary,
} from '../tests/architecture/function-anatomy-scanner.js';
import { collectProductionSourceFiles } from '../tests/architecture/source-scanner.js';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const MANIFEST_PATH = path.resolve(
  SCRIPT_DIR,
  '..',
  'tests',
  'architecture',
  'function-anatomy-exceptions.json'
);

const TICKET_PREFIX_RULES: readonly (readonly [string, string])[] = [
  ['src/core/', 'FNA-03'],
  ['src/languages/', 'FNA-04'],
  ['src/testing/', 'FNA-04'],
  ['src/frameworks/', 'FNA-05'],
  ['src/infrastructure/', 'FNA-06'],
  ['src/analysis/execution/', 'FNA-07'],
  ['src/analysis/analysis/', 'FNA-07'],
  ['src/analysis/strategies/', 'FNA-08'],
  ['src/analysis/artifacts/', 'FNA-09'],
  ['src/analysis/planning/', 'FNA-09'],
  ['src/analysis/context/', 'FNA-09'],
  ['src/analysis/complexity/', 'FNA-11'],
  ['src/analysis/callgraph/', 'FNA-11'],
  ['src/analysis/project-graph/', 'FNA-11'],
  ['src/analysis/visualize/', 'FNA-11'],
  ['src/analysis/', 'FNA-10'],
  ['src/application/baseline/', 'FNA-13'],
  ['src/application/configuration/', 'FNA-13'],
  ['src/application/composition/', 'FNA-14'],
  ['src/application/workers/', 'FNA-14'],
  ['src/application/', 'FNA-12'],
  ['src/rules/resolution/', 'FNA-15'],
  ['src/rules/registry/', 'FNA-15'],
  ['src/rules/presets/', 'FNA-15'],
  ['src/rules/models/', 'FNA-15'],
  ['src/rules/inspection/', 'FNA-15'],
  ['src/rules/angular/template/', 'FNA-17'],
  ['src/rules/angular/style/', 'FNA-17'],
  ['src/rules/angular/ssr/', 'FNA-17'],
  ['src/rules/shared/', 'FNA-18'],
  ['src/rules/angular/rxjs/', 'FNA-18'],
  ['src/rules/angular/architecture/', 'FNA-18'],
  ['src/rules/angular/security/', 'FNA-18'],
  ['src/rules/', 'FNA-16'],
  ['src/reporters/console/', 'FNA-19'],
  ['src/reporters/formatting/', 'FNA-19'],
  ['src/reporters/html/', 'FNA-19'],
  ['src/reporters/', 'FNA-20'],
  ['src/cli/', 'FNA-21'],
];

interface CliFlags {
  readonly json: boolean;
  readonly seedManifest: boolean;
}

function parseFlags(argv: readonly string[]): CliFlags {
  return {
    json: argv.includes('--json'),
    seedManifest: argv.includes('--seed-manifest'),
  };
}

function resolveTargetTicket(relativePath: string): string {
  for (const [prefix, ticket] of TICKET_PREFIX_RULES) {
    if (relativePath.startsWith(prefix)) return ticket;
  }
  return 'FNA-22';
}

function seedLegacyManifest(violations: readonly FunctionMetrics[]): void {
  const sorted = [...violations].sort((a, b) =>
    `${a.file}::${a.id}`.localeCompare(`${b.file}::${b.id}`)
  );
  const manifest = {
    thresholds: ANATOMY_THRESHOLDS,
    permanentExceptions: [],
    legacyDebt: sorted.map((entry) => ({
      file: entry.file,
      id: entry.id,
      maxLength: entry.length,
      maxParams: entry.params,
      maxNesting: entry.nesting,
      maxComplexity: entry.complexity,
      allowMissingExportedReturnType: entry.missingExportedReturnType,
      targetTicket: resolveTargetTicket(entry.file),
    })),
  };
  writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  console.log(
    `Seeded ${manifest.legacyDebt.length} legacy entries to tests/architecture/function-anatomy-exceptions.json`
  );
}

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
  const flags = parseFlags(process.argv.slice(2));
  const sourceFiles = collectProductionSourceFiles();
  const metrics = scanProductionFunctionAnatomy(sourceFiles);
  const violations = metrics.filter(isAnatomyViolation);
  const summaries = summarizeByModule(metrics, sourceFiles);

  if (flags.seedManifest) {
    seedLegacyManifest(violations);
    return;
  }

  if (flags.json) {
    console.log(
      JSON.stringify(
        { thresholds: ANATOMY_THRESHOLDS, summaries, violations },
        null,
        2
      )
    );
    return;
  }

  printSummaryTable(summaries, violations.length);
}

main();
