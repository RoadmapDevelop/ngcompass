import path from 'node:path';
import process from 'node:process';
import type { RuleResult } from '../../core/index.js';
import { getAnalysisStatus } from '../formatting/analysis-status.js';
import { defaultSourceReader } from '../formatting/code-frame.js';
import type { ParseError, ResultSummary, SourceReader } from '../models/index.js';
import { buildScript } from './script.js';
import {
  buildParseErrorsSection,
  buildSkippedFilesSection,
} from './sections.js';
import {
  buildControlsSection,
  buildFileListSection,
  buildFilesHtml,
  buildHeadSection,
  buildHeroSection,
  buildSummaryStripSection,
  buildTopbarSection,
  type HeroSectionModel,
} from './template-sections.js';
import {
  bucketFiles,
  collectFailures,
  formatTimestamp,
  summarizeCategories,
  summarizeRules,
  summarizeSeverities,
  uniqueRules,
} from './view-model.js';

export interface HtmlReportInput {
  readonly results: ReadonlyArray<RuleResult>;
  readonly parseErrors: ReadonlyArray<ParseError>;
  readonly summary: ResultSummary;
  readonly generatedAt: Date;
  readonly sourceReader?: SourceReader;
}

interface ReportCounts {
  readonly totalFiles: number;
  readonly affectedFiles: number;
  readonly totalViolations: number;
  readonly skippedFileCount: number;
}

interface ReportStatusSummary {
  readonly statusClass: 'fail' | 'warn' | 'pass';
  readonly statusLabel: string;
  readonly passed: boolean;
}

interface ReportCopyModel {
  readonly subtitle: string;
  readonly passedCopy: string;
  readonly baselineCopy: string;
}

function pluralize(count: number, singular: string): string {
  return `${count.toLocaleString()} ${singular}${count === 1 ? '' : 's'}`;
}

function computeReportCounts(
  summary: ResultSummary,
  affectedFiles: number,
  totalViolations: number
): ReportCounts {
  return {
    totalFiles:
      summary.discoveredFiles ?? summary.scannedFiles ?? summary.totalFiles,
    affectedFiles,
    totalViolations,
    skippedFileCount:
      summary.skippedFiles ?? summary.skippedFilePaths?.length ?? 0,
  };
}

function resolveReportStatus(
  summary: ResultSummary,
  parseErrorCount: number
): ReportStatusSummary {
  const status =
    parseErrorCount > 0
      ? { status: 'failed' as const, label: 'FAILED' as const }
      : getAnalysisStatus(summary);
  const statusClass =
    status.status === 'failed'
      ? 'fail'
      : status.status === 'passed-with-warnings'
        ? 'warn'
        : 'pass';
  return {
    statusClass,
    statusLabel: status.label,
    passed: status.status === 'passed' && parseErrorCount === 0,
  };
}

function buildFailedSubtitle(
  input: HtmlReportInput,
  counts: ReportCounts,
  trailingSuffix: string
): string {
  const cachedTasks = input.summary.cachedTasks;
  const cachedCopy =
    typeof cachedTasks === 'number' && cachedTasks > 0
      ? `${cachedTasks.toLocaleString()} cached`
      : 'No cache';
  const parsePart =
    input.parseErrors.length > 0
      ? `${pluralize(input.parseErrors.length, 'parse error')}. `
      : '';
  return `${pluralize(counts.totalViolations, 'violation')} in ${counts.affectedFiles.toLocaleString()} of ${pluralize(counts.totalFiles, 'file')}. ${parsePart}${cachedCopy}.${trailingSuffix}`;
}

function buildReportCopy(
  input: HtmlReportInput,
  counts: ReportCounts,
  passed: boolean
): ReportCopyModel {
  const skippedSuffix =
    counts.skippedFileCount > 0
      ? ` ${pluralize(counts.skippedFileCount, 'file')} skipped.`
      : '';
  const suppressed = input.summary.suppressedByBaseline ?? 0;
  const baselineCopy =
    suppressed > 0 ? `${pluralize(suppressed, 'violation')} hidden by baseline.` : '';
  const trailingSuffix = `${skippedSuffix}${baselineCopy === '' ? '' : ` ${baselineCopy}`}`;
  const passedCopy =
    suppressed > 0 ? 'No new violations found' : 'No violations found';

  const subtitle = passed
    ? `${passedCopy} across ${pluralize(counts.totalFiles, 'file')}.${trailingSuffix}`
    : buildFailedSubtitle(input, counts, trailingSuffix);

  return { passedCopy, baselineCopy, subtitle };
}

function buildHeroModel(
  input: HtmlReportInput,
  counts: ReportCounts,
  status: ReportStatusSummary
): { readonly hero: HeroSectionModel; readonly copy: ReportCopyModel } {
  const copy = buildReportCopy(input, counts, status.passed);
  return {
    copy,
    hero: {
      totalFiles: counts.totalFiles,
      statusClass: status.statusClass,
      statusLabel: status.statusLabel,
      passed: status.passed,
      subtitle: copy.subtitle,
      totalErrors: input.summary.totalErrors,
      totalWarnings: input.summary.totalWarnings,
      affectedFiles: counts.affectedFiles,
      totalViolations: counts.totalViolations,
      skippedFileCount: counts.skippedFileCount,
      suppressedByBaseline: input.summary.suppressedByBaseline ?? 0,
    },
  };
}

interface DocumentShellParts {
  readonly projectName: string;
  readonly timestamp: string;
  readonly heroHtml: string;
  readonly summaryStripHtml: string;
  readonly parseErrorsHtml: string;
  readonly skippedHtml: string;
  readonly controlsHtml: string;
  readonly fileListHtml: string;
}

function buildDocumentShell(parts: DocumentShellParts): string {
  return `<!DOCTYPE html>
<html lang="en">
${buildHeadSection(parts.projectName)}
<body>
  <div class="page">
    ${buildTopbarSection(parts.timestamp, parts.projectName)}

    <section class="shell">
      ${parts.heroHtml}

      <main class="content">
        ${parts.summaryStripHtml}

        ${parts.parseErrorsHtml}

        ${parts.skippedHtml}

        ${parts.controlsHtml}

        ${parts.fileListHtml}
      </main>
    </section>

    <footer class="footer">
      <span>Generated by ngcompass</span>
    </footer>
  </div>

  <script>${buildScript()}</script>
</body>
</html>`;
}

export function buildHtml(input: HtmlReportInput): string {
  const sourceReader = input.sourceReader ?? defaultSourceReader;
  const allFailures = collectFailures(input.results);
  const fileBuckets = bucketFiles(input.results);
  const categoryCounts = summarizeCategories(allFailures);
  const counts = computeReportCounts(
    input.summary,
    fileBuckets.length,
    allFailures.length
  );
  const status = resolveReportStatus(input.summary, input.parseErrors.length);
  const { hero, copy } = buildHeroModel(input, counts, status);

  const filesHtml = buildFilesHtml({
    fileBuckets,
    sourceReader,
    passedCopy: copy.passedCopy,
    baselineCopy: copy.baselineCopy,
  });

  return buildDocumentShell({
    projectName: path.basename(process.cwd()),
    timestamp: formatTimestamp(input.generatedAt),
    heroHtml: buildHeroSection(hero),
    summaryStripHtml: buildSummaryStripSection({
      hasIssues: counts.totalViolations > 0 || input.parseErrors.length > 0,
      totalViolations: counts.totalViolations,
      severityCounts: summarizeSeverities(allFailures),
      topRules: summarizeRules(allFailures),
      categoryCounts,
    }),
    parseErrorsHtml: buildParseErrorsSection(input.parseErrors),
    skippedHtml: buildSkippedFilesSection(input.summary.skippedFilePaths ?? []),
    controlsHtml: buildControlsSection(
      categoryCounts.map(([c]) => c),
      uniqueRules(allFailures)
    ),
    fileListHtml: buildFileListSection(counts.affectedFiles, filesHtml),
  });
}
