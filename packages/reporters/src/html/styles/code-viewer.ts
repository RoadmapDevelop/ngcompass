export const ISSUES_AND_SOURCE_CSS: string = `
.file-issues {
  display: none;
  border-top: 1px solid hsl(var(--border));
}
.file-card.is-open .file-issues { display: block; }

.issue {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: 16px;
  align-items: start;
  padding: 16px 20px;
  border-top: 1px solid hsl(var(--border));
  transition: background 0.12s ease;
}
.issue:first-child { border-top: 0; }
.issue:hover { background: hsl(var(--muted) / 0.3); }

.issue-left {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 999px;
  flex: 0 0 auto;
  margin-top: 2px;
}
.issue-left svg { width: 13px; height: 13px; }
.issue.is-error .issue-left {
  background: hsl(var(--destructive-soft));
  color: hsl(var(--destructive));
}
.issue.is-warning .issue-left {
  background: hsl(var(--warning-soft));
  color: hsl(var(--warning));
}

.issue-body {
  min-width: 0;
  display: grid;
  gap: 8px;
}
.issue-message {
  font-size: 14px;
  color: hsl(var(--foreground));
  line-height: 1.5;
}
.issue-recommendation {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 9px 12px;
  background: hsl(var(--muted) / 0.55);
  border-top: 1px solid hsl(var(--border));
}
.issue-recommendation svg {
  width: 13px;
  height: 13px;
  flex-shrink: 0;
  margin-top: 2px;
  color: hsl(var(--brand));
}
.recommendation-body {
  font-size: 12.5px;
  line-height: 1.5;
  color: hsl(var(--foreground));
}
.recommendation-label {
  display: inline-block;
  margin-right: 6px;
  font-size: 10.5px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: hsl(var(--brand));
  vertical-align: baseline;
  position: relative;
  top: -0.5px;
}
.issue-meta {
  color: hsl(var(--muted-foreground));
  display: flex;
  flex-wrap: wrap;
  gap: 6px 12px;
  font-size: 12px;
  align-items: center;
}
.issue-rule {
  font: 12px/1.4 var(--font-mono);
  color: hsl(var(--muted-foreground));
}
.issue-meta .sep {
  width: 3px; height: 3px; border-radius: 999px;
  background: hsl(var(--muted-foreground) / 0.5);
}
.issue-loc {
  color: hsl(var(--muted-foreground));
  font: 12px/1.4 var(--font-mono);
  align-self: start;
  margin-top: 4px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.source-block {
  margin-top: 4px;
  border: 1px solid hsl(var(--border));
  border-radius: var(--radius);
  overflow: hidden;
}
.source-context {
  background: hsl(var(--muted) / 0.45);
}
.source-block > .source-context {
  border: none;
  border-radius: 0;
  overflow: visible;
  margin-top: 0;
}
.source-title {
  padding: 8px 12px;
  border-bottom: 1px solid hsl(var(--border));
  color: hsl(var(--muted-foreground));
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}
.source-context pre {
  margin: 0;
  overflow-x: auto;
  font: 12px/1.6 var(--font-mono);
}
.code-line {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  min-width: max-content;
}
.code-line.is-hit {
  background: hsl(var(--destructive) / 0.08);
}
.code-gutter {
  padding: 0 12px;
  color: hsl(var(--muted-foreground));
  user-select: none;
  text-align: right;
  border-right: 1px solid hsl(var(--border));
}
.code-text {
  padding: 0 12px;
  color: hsl(var(--foreground));
  white-space: pre;
}


.parse-errors .card-body { padding-top: 20px; }

.parse-list { display: grid; gap: 10px; }
.parse-item {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 12px;
  padding: 16px 20px;
  border-radius: var(--radius);
  border: 1px solid hsl(var(--destructive-border));
  background: hsl(var(--destructive-soft));
}
.parse-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 999px;
  color: hsl(var(--destructive));
  background: hsl(var(--background) / 0.68);
  flex: 0 0 auto;
  margin-top: 1px;
}
.parse-icon svg {
  width: 13px;
  height: 13px;
}
.parse-copy { min-width: 0; }
.parse-path {
  font: 12px/1.4 var(--font-mono);
  color: hsl(var(--destructive));
  font-weight: 500;
}
.parse-message {
  margin-top: 8px;
  color: hsl(var(--foreground));
  font-size: 13px;
  line-height: 1.5;
}

`;
