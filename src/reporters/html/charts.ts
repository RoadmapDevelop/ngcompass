import {
  SEVERITY_ORDER,
  categoryColorClass,
  escapeHtml,
  humanSeverity,
  severityColorClass,
  type SeverityCount,
} from './view-model.js';

function buildEmptySeverityChart(): string {
  return `<div class="severity-strip">
  <div class="severity-row">
    <div class="severity-items">
      <span class="severity-chip"><span class="dot sev-low"></span><span class="severity-label">No issues</span><span class="severity-val">0</span></span>
    </div>
    <span class="files-count">0 total</span>
  </div>
  <div class="severity-track"></div>
</div>`;
}

function buildSeverityChips(
  activeSeverities: readonly string[],
  severityCounts: SeverityCount,
  total: number
): string {
  return activeSeverities
    .map((severity) => {
      const count = severityCounts[severity] ?? 0;
      const pct = Math.round((count / total) * 100);
      return `<span class="severity-chip"><span class="dot ${severityColorClass(severity)}"></span><span class="severity-label">${escapeHtml(humanSeverity(severity))}</span><span class="severity-val">${count.toLocaleString()}</span><span class="severity-pct">${pct}%</span></span>`;
    })
    .join('');
}

function buildSeveritySegments(
  activeSeverities: readonly string[],
  severityCounts: SeverityCount,
  total: number
): string {
  return activeSeverities
    .map((severity) => {
      const count = severityCounts[severity] ?? 0;
      const pct = ((count / total) * 100).toFixed(2);
      return `<span class="severity-seg ${severityColorClass(severity)}" style="width:${pct}%"></span>`;
    })
    .join('');
}

export function buildSeverityChart(
  severityCounts: SeverityCount,
  total: number
): string {
  const activeSeverities = SEVERITY_ORDER.filter(
    (s) => (severityCounts[s] ?? 0) > 0
  );

  if (total === 0 || activeSeverities.length === 0) {
    return buildEmptySeverityChart();
  }

  const chips = buildSeverityChips(activeSeverities, severityCounts, total);
  const segments = buildSeveritySegments(
    activeSeverities,
    severityCounts,
    total
  );
  return `<div class="severity-strip">
  <div class="severity-row">
    <div class="severity-items">${chips}</div>
    <span class="files-count">${total.toLocaleString()} total</span>
  </div>
  <div class="severity-track" role="img" aria-label="Severity distribution">${segments}</div>
</div>`;
}

export function buildCategoryChart(
  categoryCounts: ReadonlyArray<[string, number]>,
  total: number
): string {
  if (total === 0 || categoryCounts.length === 0) {
    return '<div class="category-empty">None</div>';
  }

  const max = categoryCounts[0]?.[1] ?? 1;
  return `<div class="category-chart">
  ${categoryCounts
    .map(([category, count]) => {
      const pct = Math.round((count / total) * 100);
      const width = Math.max(4, Math.round((count / max) * 100));
      const colorClass = categoryColorClass(category);
      const escaped = escapeHtml(category);
      return `<button type="button" class="breakdown-row category-row ${colorClass}" data-pick-category="${escaped}" style="--bar:${width}%">
    <span class="category-label"><span class="dot ${colorClass}"></span><span class="category-name">${escaped}</span></span>
    <span class="category-count">${count.toLocaleString()} <span>${pct}%</span></span>
  </button>`;
    })
    .join('\n')}
</div>`;
}
