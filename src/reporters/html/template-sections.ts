import type { SourceReader } from '../models/index.js';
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
import { buildCategoryChart, buildSeverityChart } from './charts.js';
import { buildFileCard } from './sections.js';
import { buildStyles } from './styles/index.js';
import {
  buildSelectOptions,
  categoryColorClass,
  categoryForRule,
  escapeHtml,
  type FileBucket,
  type SeverityCount,
} from './view-model.js';

export interface HeroSectionModel {
  readonly totalFiles: number;
  readonly statusClass: 'fail' | 'warn' | 'pass';
  readonly statusLabel: string;
  readonly passed: boolean;
  readonly subtitle: string;
  readonly totalErrors: number;
  readonly totalWarnings: number;
  readonly affectedFiles: number;
  readonly totalViolations: number;
  readonly skippedFileCount: number;
  readonly suppressedByBaseline: number;
}

export interface SummaryStripModel {
  readonly hasIssues: boolean;
  readonly totalViolations: number;
  readonly severityCounts: SeverityCount;
  readonly topRules: ReadonlyArray<[string, number]>;
  readonly categoryCounts: ReadonlyArray<[string, number]>;
}

export interface FilesSectionModel {
  readonly fileBuckets: readonly FileBucket[];
  readonly sourceReader: SourceReader;
  readonly passedCopy: string;
  readonly baselineCopy: string;
}

interface StatCardSpec {
  readonly label: string;
  readonly value: number;
  readonly icon: string;
  readonly iconTone?: 'destructive' | 'warning';
  readonly valueTone?: 'destructive' | 'warning';
}

export function buildHeadSection(projectName: string): string {
  return `<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>ngcompass &mdash; ${escapeHtml(projectName)}</title>
  <link rel="icon" type="image/png" href="${brandLogoSrc()}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:ital,wght@0,400;0,500;1,400&display=swap" rel="stylesheet">
  <style>${buildStyles()}</style>
</head>`;
}

export function buildTopbarSection(
  timestamp: string,
  projectName: string
): string {
  return `<header class="topbar">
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
    </header>`;
}

function buildStatCard(spec: StatCardSpec): string {
  const iconClass = spec.iconTone ? ` ${spec.iconTone}` : '';
  const valueClass = spec.valueTone ? ` ${spec.valueTone}` : '';
  return `<div class="card stat-card">
            <div class="stat-top">
              <div class="stat-label">${spec.label}</div>
              <div class="stat-icon${iconClass}">${spec.icon}</div>
            </div>
            <div class="stat-value${valueClass}">${spec.value.toLocaleString()}</div>
          </div>`;
}

function buildBaseStatCardSpecs(hero: HeroSectionModel): StatCardSpec[] {
  const errorTone = hero.totalErrors > 0 ? 'destructive' : undefined;
  const warningTone = hero.totalWarnings > 0 ? 'warning' : undefined;
  const skippedTone = hero.skippedFileCount > 0 ? 'warning' : undefined;
  return [
    {
      label: 'Errors',
      value: hero.totalErrors,
      icon: iconAlert(),
      iconTone: errorTone,
      valueTone: errorTone,
    },
    {
      label: 'Warnings',
      value: hero.totalWarnings,
      icon: iconWarning(),
      iconTone: warningTone,
      valueTone: warningTone,
    },
    {
      label: 'Files with issues',
      value: hero.affectedFiles,
      icon: iconFile(),
    },
    {
      label: 'Violations',
      value: hero.totalViolations,
      icon: iconList(),
      iconTone: hero.totalViolations > 0 ? 'destructive' : undefined,
    },
    {
      label: 'Skipped',
      value: hero.skippedFileCount,
      icon: iconWarning(),
      iconTone: skippedTone,
      valueTone: skippedTone,
    },
  ];
}

function buildStatsCards(hero: HeroSectionModel): string {
  const baseHtml = buildBaseStatCardSpecs(hero)
    .map(buildStatCard)
    .join('\n          ');
  if (hero.suppressedByBaseline <= 0) return `${baseHtml}\n          `;
  const baselineCard = buildStatCard({
    label: 'Hidden by baseline',
    value: hero.suppressedByBaseline,
    icon: iconList(),
  });
  return `${baseHtml}\n          ${baselineCard}`;
}

export function buildHeroSection(hero: HeroSectionModel): string {
  return `<div class="hero">
        <div class="hero-copy">
          <div class="eyebrow">Angular static analysis Β· ${hero.totalFiles.toLocaleString()} files scanned</div>
          <div class="status-indicator ${hero.statusClass}">${escapeHtml(hero.statusLabel)}</div>
          <h1 class="hero-title ${hero.passed ? 'pass' : 'fail'}">${hero.passed ? 'Analysis Passed' : 'Issues Found'}</h1>
          <div class="hero-subtitle">${escapeHtml(hero.subtitle)}</div>
        </div>
        <div class="stats-row">
          ${buildStatsCards(hero)}
        </div>
      </div>`;
}

function buildTopRulesHtml(topRules: ReadonlyArray<[string, number]>): string {
  if (topRules.length === 0) {
    return '<div class="category-empty">None</div>';
  }
  const max = topRules[0]?.[1] ?? 1;
  return topRules
    .map(([ruleName, count]) => {
      const width = Math.max(4, Math.round((count / max) * 100));
      const escaped = escapeHtml(ruleName);
      const colorClass = categoryColorClass(categoryForRule(ruleName));
      return `<button type="button" class="breakdown-row rule-item ${colorClass}" data-pick-rule="${escaped}" style="--bar:${width}%"><span class="rule-name">${escaped}</span><span class="rule-count">${count.toLocaleString()}</span></button>`;
    })
    .join('\n');
}

export function buildSummaryStripSection(strip: SummaryStripModel): string {
  if (!strip.hasIssues) return '';
  const rulesHtml = buildTopRulesHtml(strip.topRules);

  return `
        <section class="card summary-strip">
          ${buildSeverityChart(strip.severityCounts, strip.totalViolations)}
          <div class="summary-grid">
            <div class="summary-pane">
              <div class="summary-head">
                <div class="summary-title">Top rules</div>
                <div class="files-count">${strip.topRules.length.toLocaleString()}</div>
              </div>
              <div class="rule-list">${rulesHtml}</div>
            </div>
            <div class="summary-pane">
              <div class="summary-head">
                <div class="summary-title">Category breakdown</div>
                <div class="files-count">${strip.categoryCounts.length.toLocaleString()}</div>
              </div>
              ${buildCategoryChart(strip.categoryCounts, strip.totalViolations)}
            </div>
          </div>
        </section>
        `;
}

export function buildControlsSection(
  categoryOptions: readonly string[],
  ruleOptions: readonly string[]
): string {
  return `<section class="card controls">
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
        </section>`;
}

export function buildFileListSection(
  affectedFiles: number,
  filesHtml: string
): string {
  const countLabel = `${affectedFiles.toLocaleString()} file${affectedFiles === 1 ? '' : 's'}`;
  return `<div class="files-head">
          <div class="files-title">Violations by file</div>
          <div class="files-count">${countLabel}</div>
        </div>

        <section class="file-list">
          ${filesHtml}
          <div id="noResults" class="empty hidden">
            <div>
              <div class="empty-title">No matching results</div>
              <div class="empty-sub">Try clearing search or changing the severity filter.</div>
            </div>
          </div>
        </section>`;
}

export function buildFilesHtml(files: FilesSectionModel): string {
  if (files.fileBuckets.length > 0) {
    return files.fileBuckets
      .map((bucket, index) => buildFileCard(bucket, index, files.sourceReader))
      .join('\n');
  }
  const emptySub =
    files.baselineCopy === ''
      ? 'This scan completed cleanly.'
      : escapeHtml(files.baselineCopy);
  return `
<div class="empty">
  <div>
    <div class="empty-icon">${iconFile()}</div>
    <div class="empty-title">${files.passedCopy}</div>
    <div class="empty-sub">${emptySub}</div>
  </div>
</div>`;
}
