import path from 'node:path';
import process from 'node:process';
import type { RuleResult } from '../../core/index.js';
import { getAnalysisStatus } from '../formatting/analysis-status.js';
import { defaultSourceReader } from '../formatting/code-frame.js';
import type { ParseError, ResultSummary, SourceReader } from '../models/index.js';
import {
  brandLogo,
  brandLogoSrc,
  iconAlert,
  iconFile,
  iconList,
  iconMoon,
  iconSearch,
  iconSun,
  iconWarning,
} from './icons.js';
import { buildScript } from './script.js';
import { buildCategoryChart, buildSeverityChart } from './charts.js';
import {
  buildFileCard,
  buildParseErrorsSection,
  buildSkippedFilesSection,
} from './sections.js';
import { buildStyles } from './styles/index.js';
import {
  bucketFiles,
  buildSelectOptions,
  categoryColorClass,
  categoryForRule,
  collectFailures,
  escapeHtml,
  formatTimestamp,
  summarizeCategories,
  summarizeRules,
  summarizeSeverities,
  uniqueRules,
} from './view-model.js';

function buildTopRulesHtml(
  topRules: ReadonlyArray<[string, number]>,
  topRuleMax: number
): string {
  if (topRules.length === 0) {
    return '<div class="rule-item"><div class="rule-top"><span class="rule-name">No rule violations</span><span class="rule-count">0</span></div><div class="rule-bar"><span style="width:0%"></span></div></div>';
  }
  return topRules
    .map(
      ([ruleName, count]) => `
<div class="rule-item ${categoryColorClass(categoryForRule(ruleName))}">
  <div class="rule-top">
    <span class="rule-name">${escapeHtml(ruleName)}</span>
    <span class="rule-count">${count.toLocaleString()}</span>
  </div>
  <div class="rule-bar"><span style="width:${Math.max(8, Math.round((count / topRuleMax) * 100))}%"></span></div>
</div>`
    )
    .join('\n');
}

export function buildHtml(
  results: ReadonlyArray<RuleResult>,
  parseErrors: ReadonlyArray<ParseError>,
  summary: ResultSummary,
  generatedAt: Date,
  sourceReader: SourceReader = defaultSourceReader
): string {
  const allFailures = collectFailures(results);
  const fileBuckets = bucketFiles(results);
  const severityCounts = summarizeSeverities(allFailures);
  const categoryCounts = summarizeCategories(allFailures);
  const topRules = summarizeRules(allFailures);
  const ruleOptions = uniqueRules(allFailures);
  const categoryOptions = categoryCounts.map(([category]) => category);
  const topRuleMax = topRules[0]?.[1] ?? 1;
  const projectName = path.basename(process.cwd());
  const timestamp = formatTimestamp(generatedAt);

  const totalViolations = allFailures.length;
  const totalFiles =
    summary.discoveredFiles ?? summary.scannedFiles ?? summary.totalFiles;
  const affectedFiles = fileBuckets.length;
  const skippedFileCount =
    summary.skippedFiles ?? summary.skippedFilePaths?.length ?? 0;
  const skippedSuffix =
    skippedFileCount > 0
      ? ` ${skippedFileCount.toLocaleString()} file${skippedFileCount === 1 ? '' : 's'} skipped.`
      : '';
  const hasIssues = totalViolations > 0 || parseErrors.length > 0;
  const status =
    parseErrors.length > 0
      ? { status: 'failed' as const, label: 'FAILED' as const }
      : getAnalysisStatus(summary);
  const passed = status.status === 'passed' && parseErrors.length === 0;
  const statusClass =
    status.status === 'failed'
      ? 'fail'
      : status.status === 'passed-with-warnings'
        ? 'warn'
        : 'pass';
  const cachedCopy =
    typeof summary.cachedTasks === 'number' && summary.cachedTasks > 0
      ? `${summary.cachedTasks.toLocaleString()} cached`
      : 'No cache';
  const suppressedByBaseline = summary.suppressedByBaseline ?? 0;
  const baselineCopy =
    suppressedByBaseline > 0
      ? `${suppressedByBaseline.toLocaleString()} violation${suppressedByBaseline === 1 ? '' : 's'} hidden by baseline.`
      : '';
  const baselineSuffix = baselineCopy === '' ? '' : ` ${baselineCopy}`;
  const passedCopy =
    suppressedByBaseline > 0
      ? 'No new violations found'
      : 'No violations found';

  const subtitle = passed
    ? `${passedCopy} across ${totalFiles.toLocaleString()} file${totalFiles === 1 ? '' : 's'}.${skippedSuffix}${baselineSuffix}`
    : `${totalViolations.toLocaleString()} violation${totalViolations === 1 ? '' : 's'} in ${affectedFiles.toLocaleString()} of ${totalFiles.toLocaleString()} file${totalFiles === 1 ? '' : 's'}. ${parseErrors.length > 0 ? `${parseErrors.length.toLocaleString()} parse error${parseErrors.length === 1 ? '' : 's'}. ` : ''}${cachedCopy}.${skippedSuffix}${baselineSuffix}`;

  const rulesHtml = buildTopRulesHtml(topRules, topRuleMax);
  const parseErrorsBlock = buildParseErrorsSection(parseErrors);
  const skippedBlock = buildSkippedFilesSection(summary.skippedFilePaths ?? []);

  const filesHtml =
    fileBuckets.length > 0
      ? fileBuckets
          .map((bucket, index) => buildFileCard(bucket, index, sourceReader))
          .join('\n')
      : `
<div class="empty">
  <div>
    <div class="empty-icon">${iconFile()}</div>
    <div class="empty-title">${passedCopy}</div>
    <div class="empty-sub">${baselineCopy === '' ? 'This scan completed cleanly.' : escapeHtml(baselineCopy)}</div>
  </div>
</div>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset=”UTF-8”>
  <meta name=”viewport” content=”width=device-width, initial-scale=1.0”>
  <title>ngcompass &mdash; ${escapeHtml(projectName)}</title>
  <link rel=”icon” type=”image/png” href=”${brandLogoSrc()}”>
  <link rel=”preconnect” href=”https://fonts.googleapis.com”>
  <link rel=”preconnect” href=”https://fonts.gstatic.com” crossorigin>
  <link href=”https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&display=swap” rel=”stylesheet”>
  <style>${buildStyles()}</style>
</head>
<body>
  <div class="page">
    <header class="topbar">
      <div class="brand">
        ${brandLogo()}
        <span class="brand-name">ngcompass</span>
      </div>
      <div class="topbar-meta">
        <span>${escapeHtml(timestamp)}</span>
        <span class="sep"></span>
        <span>${escapeHtml(projectName)}</span>
        <button type="button" class="theme-toggle" id="themeToggle" aria-label="Switch to dark theme" title="Switch to dark theme">${iconMoon()}${iconSun()}</button>
      </div>
    </header>

    <section class="shell">
      <div class="hero">
        <div class="hero-copy">
          <div class="eyebrow">Angular static analysis Β· ${totalFiles.toLocaleString()} files scanned</div>
          <div class="status-indicator ${statusClass}">${escapeHtml(status.label)}</div>
          <h1 class="hero-title ${passed ? 'pass' : 'fail'}">${passed ? 'Analysis Passed' : 'Issues Found'}</h1>
          <div class="hero-subtitle">${escapeHtml(subtitle)}</div>
        </div>
        <div class="stats-row">
          <div class="card stat-card">
            <div class="stat-top">
              <div class="stat-label">Errors</div>
              <div class="stat-icon${summary.totalErrors > 0 ? ' destructive' : ''}">${iconAlert()}</div>
            </div>
            <div class="stat-value${summary.totalErrors > 0 ? ' destructive' : ''}">${summary.totalErrors.toLocaleString()}</div>
          </div>
          <div class="card stat-card">
            <div class="stat-top">
              <div class="stat-label">Warnings</div>
              <div class="stat-icon${summary.totalWarnings > 0 ? ' warning' : ''}">${iconWarning()}</div>
            </div>
            <div class="stat-value${summary.totalWarnings > 0 ? ' warning' : ''}">${summary.totalWarnings.toLocaleString()}</div>
          </div>
          <div class="card stat-card">
            <div class="stat-top">
              <div class="stat-label">Files with issues</div>
              <div class="stat-icon">${iconFile()}</div>
            </div>
            <div class="stat-value">${affectedFiles.toLocaleString()}</div>
          </div>
          <div class="card stat-card">
            <div class="stat-top">
              <div class="stat-label">Violations</div>
              <div class="stat-icon${totalViolations > 0 ? ' destructive' : ''}">${iconList()}</div>
            </div>
            <div class="stat-value">${totalViolations.toLocaleString()}</div>
          </div>
          <div class="card stat-card">
            <div class="stat-top">
              <div class="stat-label">Skipped</div>
              <div class="stat-icon${skippedFileCount > 0 ? ' warning' : ''}">${iconWarning()}</div>
            </div>
            <div class="stat-value${skippedFileCount > 0 ? ' warning' : ''}">${skippedFileCount.toLocaleString()}</div>
          </div>
          ${suppressedByBaseline > 0 ? `<div class="card stat-card">
            <div class="stat-top">
              <div class="stat-label">Hidden by baseline</div>
              <div class="stat-icon">${iconList()}</div>
            </div>
            <div class="stat-value">${suppressedByBaseline.toLocaleString()}</div>
          </div>` : ''}
        </div>
      </div>

      <main class="content">
        ${hasIssues ? `
        <section class="summary-strip">
          <div class="card">
            <div class="card-head">
              <div class="card-title">Severity breakdown</div>
              <div class="files-count">${totalViolations.toLocaleString()} total</div>
            </div>
            <div class="card-body">${buildSeverityChart(severityCounts, totalViolations)}</div>
          </div>
          <div class="card">
            <div class="card-head">
              <div class="card-title">Top rules</div>
              <div class="files-count">${topRules.length.toLocaleString()}</div>
            </div>
            <div class="card-body"><div class="rule-list">${rulesHtml}</div></div>
          </div>
          <div class="card">
            <div class="card-head">
              <div class="card-title">Category breakdown</div>
              <div class="files-count">${categoryCounts.length.toLocaleString()}</div>
            </div>
            <div class="card-body">${buildCategoryChart(categoryCounts, totalViolations)}</div>
          </div>
        </section>
        ` : ''}

        ${parseErrorsBlock}

        ${skippedBlock}

        <section class="card controls">
          <div class="controls-row">
            <label class="searchbox" aria-label="Search issues">
              ${iconSearch()}
              <input id="searchInput" type="search" placeholder="Search files, rules, messages..." autocomplete="off" spellcheck="false">
            </label>
            <div class="actions">
              <select id="categoryFilter" class="selectbox" aria-label="Filter by category">
                <option value="all">All categories</option>
                ${buildSelectOptions(categoryOptions)}
              </select>
              <select id="ruleFilter" class="selectbox" aria-label="Filter by rule">
                <option value="all">All rules</option>
                ${buildSelectOptions(ruleOptions)}
              </select>
              <button type="button" class="btn" data-filter="errors">Errors</button>
              <button type="button" class="btn" data-filter="warnings">Warnings</button>
              <button type="button" class="btn" id="expandAll">Expand all</button>
              <button type="button" class="btn" id="collapseAll">Collapse all</button>
            </div>
          </div>
        </section>

        <div class="files-head">
          <div class="files-title">Violations by file</div>
          <div class="files-count">${affectedFiles.toLocaleString()} file${affectedFiles === 1 ? '' : 's'}</div>
        </div>

        <section class="file-list">
          ${filesHtml}
          <div id="noResults" class="empty hidden">
            <div>
              <div class="empty-title">No matching results</div>
              <div class="empty-sub">Try clearing search or changing the severity filter.</div>
            </div>
          </div>
        </section>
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
