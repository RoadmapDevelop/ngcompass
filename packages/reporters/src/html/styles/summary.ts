export const SUMMARY_AND_RULES_CSS: string = `
.stats-row {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
}

.card {
  border: 1px solid hsl(var(--border));
  border-radius: var(--radius-lg);
  background: hsl(var(--card));
  color: hsl(var(--card-foreground));
}

.stat-card {
  padding: 22px 24px;
  display: grid;
  gap: 10px;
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
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.stat-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: var(--radius);
  color: hsl(var(--muted-foreground));
  background: hsl(var(--muted));
  flex: 0 0 auto;
}
.stat-icon svg {
  width: 17px;
  height: 17px;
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
  font-size: 32px;
  line-height: 1;
  font-weight: 700;
  letter-spacing: -0.03em;
  color: hsl(var(--foreground));
}
.stat-value.destructive { color: hsl(var(--destructive)); }
.stat-value.warning { color: hsl(var(--warning)); }


.content { display: grid; gap: 32px; }

.summary-strip {
  display: grid;
  grid-template-columns: 1.05fr 1fr 1fr;
  gap: 20px;
}


.card-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 16px;
  padding: 20px 24px 0;
}

.card-title {
  font-size: 14px;
  font-weight: 600;
  color: hsl(var(--foreground));
  letter-spacing: -0.01em;
}

.card-sub {
  color: hsl(var(--muted-foreground));
  font-size: 12px;
}

.card-body {
  padding: 16px 24px 24px;
}


.dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  flex: 0 0 auto;
  background: currentColor;
}


.rule-list { display: grid; gap: 18px; }

.rule-item {
  display: grid;
  gap: 8px;
  color: hsl(var(--brand));
}
.rule-top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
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
  color: currentColor;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.rule-bar {
  height: 5px;
  border-radius: 999px;
  background: hsl(var(--muted) / 0.72);
  overflow: hidden;
}
.rule-bar > span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, currentColor, hsl(var(--cyan)));
  box-shadow: 0 0 18px currentColor;
}

.category-chart {
  display: grid;
  gap: 14px;
}
.category-row { display: grid; gap: 8px; }
.category-top {
  display: flex;
  justify-content: space-between;
  gap: 12px;
}
.category-name {
  font-size: 13px;
  font-weight: 600;
  color: hsl(var(--foreground));
}
.category-count {
  font-size: 12px;
  font-weight: 600;
  color: hsl(var(--foreground));
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.category-count span {
  color: hsl(var(--muted-foreground));
  font-weight: 400;
}
.category-bar {
  height: 7px;
  border-radius: 999px;
  background: hsl(var(--muted));
  overflow: hidden;
}
.category-bar > span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: currentColor;
}
.category-empty {
  color: hsl(var(--muted-foreground));
  font-size: 13px;
}

`;
