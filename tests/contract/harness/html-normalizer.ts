/**
 * @fileoverview Deterministic extractor for the structured data payload embedded in ngcompass HTML reports.
 */
import { normalizeWorkspaceText, toPosixPath } from './normalizer.js';

export interface NormalizedHtmlIssue {
  readonly ruleId: string;
  readonly severity: string;
  readonly category: string;
  readonly location: string;
  readonly message: string;
}

export interface NormalizedHtmlPayload {
  readonly statusLabel: string;
  readonly categoryOptions: readonly string[];
  readonly ruleOptions: readonly string[];
  readonly files: readonly {
    readonly filePath: string;
    readonly issues: readonly NormalizedHtmlIssue[];
  }[];
}

const HTML_ENTITY_MAP: ReadonlyMap<string, string> = new Map([
  ['&amp;', '&'],
  ['&lt;', '<'],
  ['&gt;', '>'],
  ['&quot;', '"'],
  ['&#39;', "'"],
  ['&#x27;', "'"],
]);

const HTML_ENTITY_RE = /&(?:amp|lt|gt|quot|#39|#x27);/g;
const STATUS_INDICATOR_RE =
  /<div class="status-indicator [^"]*">([\s\S]*?)<\/div>/;
const SELECT_OPTIONS_RE = /<option value="([^"]+)">/g;
const FILE_CARD_RE =
  /<section class="file-card[^"]*"[^>]*data-file-card[^>]*>([\s\S]*?)<\/section>/g;
const FILE_SUB_RE = /<span class="file-sub">([\s\S]*?)<\/span>/;
const ISSUE_RE =
  /<div class="issue [^"]*" data-severity="([^"]*)" data-category="([^"]*)" data-rule="([^"]*)"[^>]*>([\s\S]*?)<div class="issue-loc">([\s\S]*?)<\/div>/g;
const ISSUE_MESSAGE_RE = /<div class="issue-message">([\s\S]*?)<\/div>/;

function decodeHtml(value: string): string {
  return value
    .replace(HTML_ENTITY_RE, (entity) => HTML_ENTITY_MAP.get(entity) ?? entity)
    .trim();
}

function extractSelectOptions(html: string, selectId: string): string[] {
  const selectRe = new RegExp(
    `<select id="${selectId}"[^>]*>([\\s\\S]*?)<\\/select>`
  );
  const match = selectRe.exec(html);
  if (!match) return [];
  const options: string[] = [];
  for (const optMatch of match[1].matchAll(SELECT_OPTIONS_RE)) {
    const value = decodeHtml(optMatch[1]);
    if (value !== 'all') options.push(value);
  }
  return options;
}

/**
 * Extracts normalized status, filter options, file buckets, and issues from an HTML report.
 */
export function extractHtmlReportPayload(
  html: string,
  workspaceDir: string
): NormalizedHtmlPayload {
  const statusMatch = STATUS_INDICATOR_RE.exec(html);
  const statusLabel = statusMatch ? decodeHtml(statusMatch[1]) : '';

  const files: { filePath: string; issues: NormalizedHtmlIssue[] }[] = [];
  for (const cardMatch of html.matchAll(FILE_CARD_RE)) {
    const cardBody = cardMatch[1];
    const fileSubMatch = FILE_SUB_RE.exec(cardBody);
    const filePath = fileSubMatch
      ? toPosixPath(decodeHtml(fileSubMatch[1]))
      : '';
    const issues: NormalizedHtmlIssue[] = [];

    for (const issueMatch of cardBody.matchAll(ISSUE_RE)) {
      const messageMatch = ISSUE_MESSAGE_RE.exec(issueMatch[4]);
      const rawMessage = messageMatch ? decodeHtml(messageMatch[1]) : '';
      issues.push({
        severity: decodeHtml(issueMatch[1]),
        category: decodeHtml(issueMatch[2]),
        ruleId: decodeHtml(issueMatch[3]),
        location: decodeHtml(issueMatch[5]),
        message: normalizeWorkspaceText(rawMessage, workspaceDir),
      });
    }
    files.push({ filePath, issues });
  }

  return {
    statusLabel,
    categoryOptions: extractSelectOptions(html, 'categoryFilter'),
    ruleOptions: extractSelectOptions(html, 'ruleFilter'),
    files,
  };
}
