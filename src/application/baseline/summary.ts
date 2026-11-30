import type {
  BaselineFile,
  BaselineReport,
  BaselineRuleFile,
  BaselineRuleSummary,
} from '../../core/index.js';

interface RuleSummaryContext {
  readonly totalViolations: number;
  readonly filesPerRule: number;
}

export function summarizeBaseline(
  baseline: BaselineFile,
  baselinePath: string,
  filesPerRule: number
): BaselineReport {
  const filesByRule = groupFilesByRule(baseline);
  const totalViolations = countTotalViolations(filesByRule);
  const context: RuleSummaryContext = { totalViolations, filesPerRule };

  const rules: BaselineRuleSummary[] = [];
  for (const [ruleName, files] of filesByRule) {
    rules.push(buildRuleSummary(ruleName, files, context));
  }

  return {
    path: baselinePath,
    totalFiles: Object.keys(baseline.entries).length,
    totalViolations,
    rules: rules.sort(compareRules),
  };
}

function countTotalViolations(
  filesByRule: ReadonlyMap<string, readonly BaselineRuleFile[]>
): number {
  let total = 0;
  for (const files of filesByRule.values()) {
    total += sumFileCounts(files);
  }
  return total;
}

function sumFileCounts(files: readonly BaselineRuleFile[]): number {
  let total = 0;
  for (const file of files) {
    total += file.count;
  }
  return total;
}

function buildRuleSummary(
  ruleName: string,
  files: BaselineRuleFile[],
  context: RuleSummaryContext
): BaselineRuleSummary {
  files.sort(compareFiles);
  const total = sumFileCounts(files);
  const shown =
    context.filesPerRule > 0 ? files.slice(0, context.filesPerRule) : files;

  return {
    ruleName,
    total,
    share: context.totalViolations === 0 ? 0 : total / context.totalViolations,
    fileCount: files.length,
    files: shown,
    omittedFiles: files.length - shown.length,
  };
}

function groupFilesByRule(
  baseline: BaselineFile
): Map<string, BaselineRuleFile[]> {
  const byRule = new Map<string, BaselineRuleFile[]>();
  for (const filePath of Object.keys(baseline.entries)) {
    addFileRuleCounts(filePath, baseline.entries[filePath], byRule);
  }
  return byRule;
}

function addFileRuleCounts(
  filePath: string,
  counts: Readonly<Record<string, number>>,
  byRule: Map<string, BaselineRuleFile[]>
): void {
  for (const ruleName of Object.keys(counts)) {
    const entry = { filePath, count: counts[ruleName] };
    const existing = byRule.get(ruleName);
    if (existing) existing.push(entry);
    else byRule.set(ruleName, [entry]);
  }
}

function compareFiles(a: BaselineRuleFile, b: BaselineRuleFile): number {
  if (a.count !== b.count) return b.count - a.count;
  return a.filePath.localeCompare(b.filePath);
}

function compareRules(a: BaselineRuleSummary, b: BaselineRuleSummary): number {
  if (a.total !== b.total) return b.total - a.total;
  return a.ruleName.localeCompare(b.ruleName);
}
