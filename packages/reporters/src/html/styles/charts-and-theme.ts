export const CHARTS_AND_THEME_CSS: string = `
.chart-wrap {
  display: grid;
  justify-items: center;
  align-content: start;
  gap: 22px;
}
.donut-svg {
  width: 168px;
  height: 168px;
  overflow: visible;
}
.donut-center-val {
  font-size: 20px;
  font-weight: 700;
  font-family: var(--font-sans);
  fill: hsl(var(--foreground));
  letter-spacing: -0.03em;
}
.donut-center-label {
  font-size: 10px;
  font-weight: 500;
  font-family: var(--font-sans);
  fill: hsl(var(--muted-foreground));
  text-transform: uppercase;
  letter-spacing: 0.06em;
}
.chart-legend {
  width: min(100%, 260px);
  display: grid;
  gap: 12px;
}
.chart-legend-item {
  display: flex;
  align-items: center;
  gap: 10px;
}
.chart-legend-label {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  font-weight: 500;
  color: hsl(var(--foreground));
}
.chart-legend-count {
  display: inline-flex;
  gap: 6px;
  align-items: baseline;
  font-size: 13px;
  font-weight: 600;
  color: hsl(var(--foreground));
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.chart-legend-pct {
  font-weight: 400;
  color: hsl(var(--muted-foreground));
}


.empty {
  display: grid;
  place-items: center;
  text-align: center;
  padding: 64px 32px;
  border: 1px dashed hsl(var(--border));
  border-radius: var(--radius-lg);
  color: hsl(var(--muted-foreground));
  background: hsl(var(--card));
}
.empty-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  border-radius: 999px;
  background: hsl(var(--muted));
  color: hsl(var(--muted-foreground));
  margin-bottom: 16px;
}
.empty-icon svg { width: 22px; height: 22px; }
.empty-title {
  font-size: 17px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: hsl(var(--foreground));
}
.empty-sub {
  margin-top: 6px;
  color: hsl(var(--muted-foreground));
  font-size: 13px;
  line-height: 1.5;
}


.footer {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  color: hsl(var(--muted-foreground));
  font-size: 12px;
  padding: 32px 2px 0;
  border-top: 1px solid hsl(var(--border));
  margin-top: 56px;
}

.hidden { display: none !important; }


.sev-critical { color: hsl(0 72% 51%); }
.sev-high { color: hsl(20 90% 48%); }
.sev-error { color: hsl(333 81% 53%); }
.sev-moderate { color: hsl(38 92% 50%); }
.sev-warning { color: hsl(45 93% 47%); }
.sev-low { color: hsl(142 71% 45%); }
.sev-info { color: hsl(217 91% 60%); }
.sev-hint { color: hsl(262 83% 58%); }

.cat-performance { color: hsl(333 81% 53%); }
.cat-reactivity { color: hsl(188 86% 43%); }
.cat-modern-api { color: hsl(262 83% 58%); }
.cat-security { color: hsl(0 72% 51%); }
.cat-ssr { color: hsl(217 91% 60%); }
.cat-template { color: hsl(38 92% 50%); }
.cat-testing { color: hsl(142 71% 45%); }
.cat-correctness { color: hsl(224 71% 38%); }

html[data-theme="dark"] .sev-critical { color: hsl(0 84% 65%); }
html[data-theme="dark"] .sev-high { color: hsl(24 94% 60%); }
html[data-theme="dark"] .sev-error { color: hsl(333 88% 68%); }
html[data-theme="dark"] .sev-moderate { color: hsl(38 92% 60%); }
html[data-theme="dark"] .sev-warning { color: hsl(48 96% 65%); }
html[data-theme="dark"] .sev-low { color: hsl(142 71% 55%); }
html[data-theme="dark"] .sev-info { color: hsl(213 94% 68%); }
html[data-theme="dark"] .sev-hint { color: hsl(262 83% 70%); }

html[data-theme="dark"] .cat-performance { color: hsl(333 88% 68%); }
html[data-theme="dark"] .cat-reactivity { color: hsl(188 86% 58%); }
html[data-theme="dark"] .cat-modern-api { color: hsl(262 83% 72%); }
html[data-theme="dark"] .cat-security { color: hsl(0 84% 65%); }
html[data-theme="dark"] .cat-ssr { color: hsl(213 94% 68%); }
html[data-theme="dark"] .cat-template { color: hsl(38 92% 60%); }
html[data-theme="dark"] .cat-testing { color: hsl(142 71% 55%); }
html[data-theme="dark"] .cat-correctness { color: hsl(188 86% 58%); }


@media (max-width: 1024px) {
  .summary-strip { grid-template-columns: 1fr; }
  .stats-row { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

@media (max-width: 640px) {
  .page { width: calc(100vw - 32px); padding: 24px 0 48px; }
  .hero-title { font-size: 26px; }
  .stats-row { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
  .stat-card { padding: 16px 18px; }
  .issue { grid-template-columns: auto minmax(0, 1fr); gap: 12px; padding: 14px 16px; }
  .issue-loc { grid-column: 2; margin-top: 0; }
  .file-header { padding: 14px 16px; }
  .controls { padding: 16px; }
  .controls-row { flex-direction: column; align-items: stretch; }
  .actions { align-items: stretch; }
  .selectbox, .btn { width: 100%; justify-content: center; }
  .topbar { flex-direction: column; align-items: flex-start; }
  .topbar-meta { justify-content: flex-start; }
  .card-head { padding: 16px 18px 0; }
  .card-body { padding: 14px 18px 20px; }
}
`;
