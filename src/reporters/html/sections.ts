import type { RuleFailure } from '../../core/index.js';
import { isErrorSeverity } from '../formatting/severity-utils.js';
import type { ParseError, SourceReader } from '../models/index.js';
import {
  iconAlert,
  iconChevron,
  iconFile,
  iconLightbulb,
  iconList,
  iconWarning,
} from './icons.js';
import {
  categoryForRule,
  escapeHtml,
  humanSeverity,
  relativeToRoot,
  type FileBucket,
} from './view-model.js';

function detectCodeLanguage(filePath: string): string {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  if (
    lower.endsWith('.css') ||
    lower.endsWith('.scss') ||
    lower.endsWith('.sass') ||
    lower.endsWith('.less')
  ) {
    return 'css';
  }
  return 'ts';
}

function buildSourceContext(
  failure: RuleFailure,
  sourceReader: SourceReader
): string {
  if (typeof failure.line !== 'number' || failure.line < 1) return '';
  const lines = sourceReader.readLines(failure.filePath);
  if (lines.length === 0) return '';
  const targetIndex = failure.line - 1;
  const start = Math.max(0, targetIndex - 2);
  const end = Math.min(lines.length, targetIndex + 3);
  const width = String(end).length;
  const lang = detectCodeLanguage(failure.filePath);

  const rows = lines
    .slice(start, end)
    .map((line, offset) => {
      const lineNo = start + offset + 1;
      const active = lineNo === failure.line;
      return `<span class="code-line${active ? ' is-hit' : ''}"><span class="code-gutter">${String(lineNo).padStart(width, ' ')}</span><span class="code-text">${escapeHtml(line || ' ')}</span></span>`;
    })
    .join('\n');

  return `
<div class="source-context" data-lang="${lang}">
  <div class="source-title">Source context</div>
  <pre><code>${rows}</code></pre>
</div>`;
}

function buildRecommendation(failure: RuleFailure): string {
  if (!failure.fix) return '';

  return `
<div class="issue-recommendation">
  ${iconLightbulb()}
  <div class="recommendation-body"><span class="recommendation-label">Fix</span>${escapeHtml(failure.fix)}</div>
</div>`;
}

function formatIssueLocation(failure: RuleFailure): string {
  if (typeof failure.line !== 'number') return 'β€”';
  const colSuffix =
    typeof failure.column === 'number' ? `:${failure.column}` : '';
  return `L${failure.line}${colSuffix}`;
}

function buildIssueSearchText(failure: RuleFailure, category: string): string {
  return [
    failure.ruleName,
    failure.message,
    failure.fix ?? '',
    failure.filePath,
    failure.severity,
    category,
  ]
    .join(' ')
    .toLowerCase();
}

function buildSourceBlock(
  failure: RuleFailure,
  sourceReader: SourceReader
): string {
  const sourceContext = buildSourceContext(failure, sourceReader);
  const recommendation = buildRecommendation(failure);
  if (!sourceContext && !recommendation) return '';
  return `<div class="source-block">${sourceContext}${recommendation}</div>`;
}

export function buildIssueRow(
  failure: RuleFailure,
  sourceReader: SourceReader
): string {
  const isError = isErrorSeverity(failure.severity);
  const severityClass = isError ? 'is-error' : 'is-warning';
  const icon = isError ? iconAlert() : iconWarning();
  const category = categoryForRule(failure.ruleName);
  const location = formatIssueLocation(failure);
  const searchText = buildIssueSearchText(failure, category);
  const sourceBlock = buildSourceBlock(failure, sourceReader);

  return `
<div class="issue ${severityClass}" data-severity="${escapeHtml(failure.severity)}" data-category="${escapeHtml(category)}" data-rule="${escapeHtml(failure.ruleName)}" data-search="${escapeHtml(searchText)}">
  <div class="issue-left">${icon}</div>
  <div class="issue-body">
    <div class="issue-message">${escapeHtml(failure.message)}</div>
    <div class="issue-meta">
      <span class="issue-rule">${escapeHtml(failure.ruleName)}</span>
      <span class="sep"></span>
      <span>${escapeHtml(category)}</span>
      <span class="sep"></span>
      <span>${escapeHtml(humanSeverity(failure.severity))}</span>
    </div>
    ${sourceBlock}
  </div>
  <div class="issue-loc">${escapeHtml(location)}</div>
</div>`;
}

export function buildFileCard(
  bucket: FileBucket,
  index: number,
  sourceReader: SourceReader
): string {
  const fileName = bucket.relativePath.split('/').pop() ?? bucket.relativePath;
  const issues = bucket.failures
    .map((failure) => buildIssueRow(failure, sourceReader))
    .join('\n');
  const openClass = index < 3 ? ' is-open' : '';

  return `
<section class="file-card${openClass}" data-file-card data-search="${escapeHtml(bucket.relativePath.toLowerCase())}">
  <button type="button" class="file-header" data-toggle>
    <div class="file-main">
      <span class="chevron">${iconChevron()}</span>
      <span class="file-icon">${iconFile()}</span>
      <span class="file-path">
        <span class="file-name">${escapeHtml(fileName)}</span>
        <span class="file-sub">${escapeHtml(bucket.relativePath)}</span>
      </span>
    </div>
    <span class="file-meta">
      ${bucket.errorCount > 0 ? `<span class="badge badge-error">${iconAlert()} ${bucket.errorCount} error${bucket.errorCount === 1 ? '' : 's'}</span>` : ''}
      ${bucket.warningCount > 0 ? `<span class="badge badge-warning">${iconWarning()} ${bucket.warningCount} warning${bucket.warningCount === 1 ? '' : 's'}</span>` : ''}
      <span class="badge badge-neutral">${iconList()} ${bucket.failures.length} issue${bucket.failures.length === 1 ? '' : 's'}</span>
    </span>
  </button>
  <div class="file-issues">
    ${issues}
  </div>
</section>`;
}

export function buildParseErrorsSection(
  parseErrors: ReadonlyArray<ParseError>
): string {
  if (parseErrors.length === 0) return '';
  return `
<section class="card parse-errors">
  <div class="card-head">
    <div class="card-title">Parse errors</div>
    <div class="files-count">${parseErrors.length.toLocaleString()}</div>
  </div>
  <div class="card-body">
    <div class="parse-list">
      ${parseErrors
        .map(
          (error) => `
        <div class="parse-item">
          <div class="parse-icon">${iconAlert()}</div>
          <div class="parse-copy">
            <div class="parse-path">${escapeHtml(relativeToRoot(error.filePath))}</div>
            <div class="parse-message">${escapeHtml(error.message)}</div>
          </div>
        </div>`
        )
        .join('\n')}
    </div>
  </div>
</section>`;
}

export function buildSkippedFilesSection(
  skippedFilePaths: ReadonlyArray<string>
): string {
  if (skippedFilePaths.length === 0) return '';
  return `
<section class="card parse-errors">
  <div class="card-head">
    <div class="card-title">Skipped files</div>
    <div class="files-count">${skippedFilePaths.length.toLocaleString()}</div>
  </div>
  <div class="card-body">
    <div class="parse-list">
      ${skippedFilePaths
        .map(
          (filePath) => `
        <div class="parse-item">
          <div class="parse-icon">${iconWarning()}</div>
          <div class="parse-copy">
            <div class="parse-path">${escapeHtml(relativeToRoot(filePath))}</div>
            <div class="parse-message">Type-check timed out or crashed &mdash; rules were not evaluated for this file.</div>
          </div>
        </div>`
        )
        .join('\n')}
    </div>
  </div>
</section>`;
}
