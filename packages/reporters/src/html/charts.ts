import {
  SEVERITY_ORDER,
  categoryColorClass,
  escapeHtml,
  humanSeverity,
  severityColorClass,
  type SeverityCount,
} from './view-model.js';

export function buildSeverityChart(
  severityCounts: SeverityCount,
  total: number
): string {
  const R = 54;
  const CX = 76;
  const CY = 76;
  const SW = 20;
  const circumference = 2 * Math.PI * R;

  const activeSeverities = SEVERITY_ORDER.filter(
    (s) => (severityCounts[s] ?? 0) > 0
  );

  if (total === 0 || activeSeverities.length === 0) {
    return `
<div class="chart-wrap">
  <svg viewBox="0 0 152 152" class="donut-svg" aria-label="No issues">
    <circle cx="${CX}" cy="${CY}" r="${R}" fill="none" stroke="hsl(var(--muted))" stroke-width="${SW}"/>
    <text x="${CX}" y="${CY - 6}" class="donut-center-val" text-anchor="middle">0</text>
    <text x="${CX}" y="${CY + 12}" class="donut-center-label" text-anchor="middle">issues</text>
  </svg>
  <div class="chart-legend">
    <div class="chart-legend-item">
      <span class="dot sev-low"></span>
      <span class="chart-legend-label">No issues</span>
      <span class="chart-legend-count">0</span>
    </div>
  </div>
</div>`;
  }

  let accumulated = 0;
  const segments = activeSeverities.map((severity) => {
    const count = severityCounts[severity] ?? 0;
    const segLen = (count / total) * circumference;
    const dashOffset = circumference - accumulated;
    const el = `<circle cx="${CX}" cy="${CY}" r="${R}" fill="none"
      class="${severityColorClass(severity)}" stroke="currentColor" stroke-width="${SW}"
      stroke-dasharray="${segLen.toFixed(3)} ${(circumference - segLen).toFixed(3)}"
      stroke-dashoffset="${dashOffset.toFixed(3)}"
      transform="rotate(-90 ${CX} ${CY})"/>`;
    accumulated += segLen;
    return el;
  });

  const legend = activeSeverities
    .map((severity) => {
      const count = severityCounts[severity] ?? 0;
      const pct = Math.round((count / total) * 100);
      return `<div class="chart-legend-item">
  <span class="dot ${severityColorClass(severity)}" style="background:currentColor"></span>
  <span class="chart-legend-label">${escapeHtml(humanSeverity(severity))}</span>
  <span class="chart-legend-count">${count.toLocaleString()} <span class="chart-legend-pct">${pct}%</span></span>
</div>`;
    })
    .join('');

  return `
<div class="chart-wrap">
  <svg viewBox="0 0 152 152" class="donut-svg" role="img" aria-label="Severity distribution donut chart">
    <circle cx="${CX}" cy="${CY}" r="${R}" fill="none" stroke="hsl(var(--muted))" stroke-width="${SW}"/>
    ${segments.join('\n    ')}
    <text x="${CX}" y="${CY - 7}" class="donut-center-val" text-anchor="middle">${total.toLocaleString()}</text>
    <text x="${CX}" y="${CY + 12}" class="donut-center-label" text-anchor="middle">issues</text>
  </svg>
  <div class="chart-legend">
    ${legend}
  </div>
</div>`;
}

export function buildCategoryChart(
  categoryCounts: ReadonlyArray<[string, number]>,
  total: number
): string {
  if (total === 0 || categoryCounts.length === 0) {
    return '<div class="category-empty">No category violations</div>';
  }

  const max = categoryCounts[0]?.[1] ?? 1;
  return `
<div class="category-chart">
  ${categoryCounts
    .map(([category, count]) => {
      const pct = Math.round((count / total) * 100);
      const width = Math.max(8, Math.round((count / max) * 100));
      return `
  <div class="category-row">
    <div class="category-top">
      <span class="category-name">${escapeHtml(category)}</span>
      <span class="category-count">${count.toLocaleString()} <span>${pct}%</span></span>
    </div>
    <div class="category-bar ${categoryColorClass(category)}"><span style="width:${width}%"></span></div>
  </div>`;
    })
    .join('\n')}
</div>`;
}
