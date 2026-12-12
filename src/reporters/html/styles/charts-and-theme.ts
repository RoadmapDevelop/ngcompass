export const CHARTS_AND_THEME_CSS: string = `
.severity-strip {
  display: grid;
  gap: 10px;
  padding: 13px 20px 14px;
  border-bottom: 1px solid hsl(var(--border));
}
.severity-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.severity-items {
  display: flex;
  align-items: center;
  gap: 16px;
  flex-wrap: wrap;
}
.severity-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  font-variant-numeric: tabular-nums;
}
.severity-label {
  font-weight: 500;
  color: hsl(var(--foreground));
}
.severity-val {
  font-weight: 600;
  color: hsl(var(--foreground));
}
.severity-pct {
  color: hsl(var(--muted-foreground));
  font-size: 12px;
}
.severity-track {
  display: flex;
  gap: 2px;
  height: 5px;
  border-radius: 9999px;
  background: hsl(var(--secondary));
  overflow: hidden;
}
.severity-seg {
  display: block;
  height: 100%;
  background: currentColor;
}
.severity-seg:first-child { border-radius: 9999px 0 0 9999px; }
.severity-seg:last-child { border-radius: 0 9999px 9999px 0; }
.severity-seg:only-child { border-radius: 9999px; }


.empty {
  display: grid;
  place-items: center;
  text-align: center;
  padding: 56px 32px;
  border: 1px dashed hsl(var(--border));
  border-radius: var(--radius-lg);
  color: hsl(var(--muted-foreground));
  background: hsl(var(--card));
}
.empty-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: 9999px;
  border: 1px solid hsl(var(--border));
  background: hsl(var(--secondary));
  color: hsl(var(--muted-foreground));
  margin-bottom: 14px;
}
.empty-icon svg { width: 20px; height: 20px; }
.empty-title {
  font-size: 16px;
  font-weight: 600;
  letter-spacing: -0.015em;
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
  padding: 24px 2px 0;
  border-top: 1px solid hsl(var(--border));
  margin-top: 48px;
}

.hidden { display: none !important; }


.sev-critical { color: hsl(0 84.2% 60.2%); }
.sev-high { color: hsl(24 95% 53%); }
.sev-error { color: hsl(0 72% 51%); }
.sev-moderate { color: hsl(32 95% 44%); }
.sev-warning { color: hsl(38 92% 50%); }
.sev-low { color: hsl(142 76% 36%); }
.sev-info { color: hsl(221 83% 53%); }
.sev-hint { color: hsl(262 83% 58%); }

.cat-performance { color: hsl(12 76% 61%); }
.cat-reactivity { color: hsl(173 58% 39%); }
.cat-modern-api { color: hsl(262 83% 58%); }
.cat-security { color: hsl(0 84.2% 60.2%); }
.cat-ssr { color: hsl(221 83% 53%); }
.cat-template { color: hsl(43 74% 49%); }
.cat-testing { color: hsl(142 76% 36%); }
.cat-correctness { color: hsl(240 5.9% 35%); }

html[data-theme="dark"] .sev-critical { color: hsl(0 84% 65%); }
html[data-theme="dark"] .sev-high { color: hsl(24 94% 60%); }
html[data-theme="dark"] .sev-error { color: hsl(0 84% 65%); }
html[data-theme="dark"] .sev-moderate { color: hsl(38 92% 60%); }
html[data-theme="dark"] .sev-warning { color: hsl(45 93% 62%); }
html[data-theme="dark"] .sev-low { color: hsl(142 71% 52%); }
html[data-theme="dark"] .sev-info { color: hsl(217 91% 68%); }
html[data-theme="dark"] .sev-hint { color: hsl(262 83% 72%); }

html[data-theme="dark"] .cat-performance { color: hsl(340 75% 60%); }
html[data-theme="dark"] .cat-reactivity { color: hsl(160 60% 50%); }
html[data-theme="dark"] .cat-modern-api { color: hsl(280 65% 65%); }
html[data-theme="dark"] .cat-security { color: hsl(0 84% 65%); }
html[data-theme="dark"] .cat-ssr { color: hsl(220 70% 60%); }
html[data-theme="dark"] .cat-template { color: hsl(30 80% 58%); }
html[data-theme="dark"] .cat-testing { color: hsl(142 71% 52%); }
html[data-theme="dark"] .cat-correctness { color: hsl(240 5% 75%); }


@media (max-width: 1024px) {
  .summary-grid { grid-template-columns: 1fr; }
  .summary-pane + .summary-pane {
    border-left: 0;
    border-top: 1px solid hsl(var(--border));
  }
  .stats-row { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

@media (max-width: 640px) {
  .page { width: calc(100vw - 32px); padding: 20px 0 48px; }
  .hero-title { font-size: 24px; }
  .stats-row { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
  .stat-card { padding: 14px 16px; }
  .issue { grid-template-columns: auto minmax(0, 1fr); gap: 10px; padding: 14px 16px; }
  .issue-loc { grid-column: 2; margin-top: 0; }
  .file-header { padding: 14px 16px; }
  .controls { padding: 14px; }
  .controls-row { flex-direction: column; align-items: stretch; }
  .actions { align-items: stretch; }
  .selectbox, .btn { width: 100%; justify-content: center; }
  .topbar { flex-direction: column; align-items: flex-start; }
  .topbar-meta { justify-content: flex-start; }
  .card-head { padding: 16px 16px 0; }
  .card-body { padding: 14px 16px 18px; }
}
`;
