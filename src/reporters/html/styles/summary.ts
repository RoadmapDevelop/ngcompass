export const SUMMARY_AND_RULES_CSS: string = `
.stats-row {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 14px;
}

.card {
  border: 1px solid hsl(var(--border));
  border-radius: var(--radius-lg);
  background: hsl(var(--card));
  color: hsl(var(--card-foreground));
  box-shadow: var(--shadow-xs);
}

.stat-card {
  padding: 18px 20px;
  display: grid;
  gap: 8px;
}

.stat-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.stat-label {
  color: hsl(var(--muted-foreground));
  font-size: 13px;
  font-weight: 500;
  letter-spacing: -0.01em;
}

.stat-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: var(--radius-sm);
  color: hsl(var(--muted-foreground));
  background: hsl(var(--secondary));
  flex: 0 0 auto;
}
.stat-icon svg {
  width: 15px;
  height: 15px;
}
.stat-icon.destructive {
  color: hsl(var(--destructive));
  background: hsl(var(--destructive-soft));
}
.stat-icon.warning {
  color: hsl(var(--warning));
  background: hsl(var(--warning-soft));
}

.stat-value {
  font-family: var(--font-heading);
  font-size: 28px;
  line-height: 1.1;
  font-weight: 600;
  letter-spacing: -0.025em;
  font-variant-numeric: tabular-nums;
  color: hsl(var(--foreground));
}
.stat-value.destructive { color: hsl(var(--destructive)); }
.stat-value.warning { color: hsl(var(--warning)); }


.content { display: grid; gap: 24px; }

.summary-strip {
  display: grid;
  overflow: hidden;
}

.summary-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.summary-pane {
  padding: 14px 18px 16px;
  display: grid;
  align-content: start;
  gap: 8px;
  min-width: 0;
}
.summary-pane + .summary-pane {
  border-left: 1px solid hsl(var(--border));
}

.summary-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  padding: 0 6px;
}

.summary-title {
  font-size: 12px;
  font-weight: 500;
  color: hsl(var(--muted-foreground));
}


.card-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 16px;
  padding: 18px 20px 0;
}

.card-title {
  font-size: 14px;
  font-weight: 600;
  color: hsl(var(--foreground));
  letter-spacing: -0.015em;
}

.card-sub {
  color: hsl(var(--muted-foreground));
  font-size: 12px;
}

.card-body {
  padding: 16px 20px 20px;
}


.dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  flex: 0 0 auto;
  background: currentColor;
}


.rule-list, .category-chart {
  display: grid;
  gap: 3px;
}

.breakdown-row {
  position: relative;
  appearance: none;
  border: 0;
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 5px 8px;
  border-radius: var(--radius-sm);
  background: transparent;
  text-align: left;
  cursor: pointer;
  overflow: hidden;
  transition: background 0.12s ease;
}
.breakdown-row::before {
  content: '';
  position: absolute;
  inset: 0 auto 0 0;
  width: var(--bar, 0%);
  border-radius: inherit;
  background: hsl(var(--muted) / 0.75);
  pointer-events: none;
  transition: opacity 0.12s ease;
}
.breakdown-row > * {
  position: relative;
  z-index: 1;
}
.breakdown-row:hover {
  background: hsl(var(--accent) / 0.65);
}
.breakdown-row.is-selected {
  box-shadow: inset 0 0 0 1px hsl(var(--ring) / 0.45);
  background: hsl(var(--accent));
}

.rule-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: hsl(var(--foreground));
  font: 12px/1.4 var(--font-mono);
}
.rule-count {
  font-weight: 500;
  color: hsl(var(--muted-foreground));
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.category-label {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.category-name {
  font-size: 12.5px;
  font-weight: 500;
  color: hsl(var(--foreground));
}
.category-count {
  font-size: 12px;
  font-weight: 500;
  color: hsl(var(--foreground));
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.category-count span {
  color: hsl(var(--muted-foreground));
  font-weight: 400;
  margin-left: 3px;
}
.category-empty {
  padding: 4px 6px;
  color: hsl(var(--muted-foreground));
  font-size: 12px;
}

`;
