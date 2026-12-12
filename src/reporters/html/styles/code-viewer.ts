export const ISSUES_AND_SOURCE_CSS: string = `
.file-issues {
  display: none;
  border-top: 1px solid hsl(var(--border));
}
.file-card.is-open .file-issues { display: block; }

.issue {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: 14px;
  align-items: start;
  padding: 14px 18px;
  border-top: 1px solid hsl(var(--border));
  transition: background 0.12s ease;
}
.issue:first-child { border-top: 0; }
.issue:hover { background: hsl(var(--muted) / 0.35); }

.issue-left {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: 9999px;
  flex: 0 0 auto;
  margin-top: 2px;
}
.issue-left svg { width: 12px; height: 12px; }
.issue.is-error .issue-left {
  background: hsl(var(--destructive-soft));
  color: hsl(var(--destructive));
  border: 1px solid hsl(var(--destructive-border));
}
.issue.is-warning .issue-left {
  background: hsl(var(--warning-soft));
  color: hsl(var(--warning));
  border: 1px solid hsl(var(--warning-border));
}

.issue-body {
  min-width: 0;
  display: grid;
  gap: 8px;
}
.issue-message {
  font-size: 13.5px;
  font-weight: 500;
  color: hsl(var(--foreground));
  line-height: 1.5;
}
.issue-recommendation {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px 12px;
  background: hsl(var(--muted) / 0.5);
  border-top: 1px solid hsl(var(--border));
}
.issue-recommendation svg {
  width: 14px;
  height: 14px;
  flex-shrink: 0;
  margin-top: 2px;
  color: hsl(var(--foreground));
}
.recommendation-body {
  font-size: 12.5px;
  line-height: 1.5;
  color: hsl(var(--muted-foreground));
}
.recommendation-label {
  display: inline-block;
  margin-right: 6px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.01em;
  color: hsl(var(--foreground));
}
.issue-meta {
  color: hsl(var(--muted-foreground));
  display: flex;
  flex-wrap: wrap;
  gap: 6px 10px;
  font-size: 12px;
  align-items: center;
}
.issue-rule {
  font: 12px/1.4 var(--font-mono);
  color: hsl(var(--foreground) / 0.8);
}
.issue-meta .sep {
  width: 3px; height: 3px; border-radius: 999px;
  background: hsl(var(--muted-foreground) / 0.45);
}
.issue-loc {
  color: hsl(var(--muted-foreground));
  font: 12px/1.4 var(--font-mono);
  align-self: start;
  margin-top: 2px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.source-block {
  margin-top: 2px;
  border: 1px solid hsl(var(--border));
  border-radius: var(--radius);
  background: hsl(var(--background));
  overflow: hidden;
}
.source-context {
  background: hsl(240 5% 97.5%);
  --tok-comment: #6e7781;
  --tok-keyword: #8250df;
  --tok-string: #0a7b4f;
  --tok-number: #b35900;
  --tok-fn: #0969da;
  --tok-type: #953800;
  --tok-decorator: #9a6700;
  --tok-tag: #cf222e;
  --tok-attr: #0550ae;
  --tok-interp: #0e7490;
  --tok-prop: #0550ae;
}
html[data-theme="dark"] .source-context {
  background: hsl(240 10% 7%);
  --tok-comment: #71717a;
  --tok-keyword: #c084fc;
  --tok-string: #4ade80;
  --tok-number: #fb923c;
  --tok-fn: #60a5fa;
  --tok-type: #fbbf24;
  --tok-decorator: #facc15;
  --tok-tag: #f87171;
  --tok-attr: #38bdf8;
  --tok-interp: #2dd4bf;
  --tok-prop: #7dd3fc;
}
.source-block > .source-context {
  border: none;
  border-radius: 0;
  overflow: visible;
  margin-top: 0;
}
.source-title {
  padding: 6px 12px;
  border-bottom: 1px solid hsl(var(--border));
  background: hsl(var(--muted) / 0.55);
  color: hsl(var(--muted-foreground));
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.02em;
}
.source-context pre {
  margin: 0;
  padding: 8px 0;
  overflow-x: auto;
  font: 12.5px/1.7 var(--font-mono);
  font-variant-ligatures: contextual;
}
.source-context code {
  font-family: inherit;
}
.code-line {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  min-width: max-content;
}
.code-line.is-hit {
  background: hsl(var(--destructive) / 0.1);
  box-shadow: inset 2px 0 0 hsl(var(--destructive));
}
.code-gutter {
  padding: 0 12px;
  color: hsl(var(--muted-foreground) / 0.7);
  user-select: none;
  text-align: right;
  border-right: 1px solid hsl(var(--border));
}
.code-text {
  padding: 0 14px;
  color: hsl(var(--foreground));
  white-space: pre;
}
.tok-comment { color: var(--tok-comment); font-style: italic; }
.tok-keyword { color: var(--tok-keyword); font-weight: 500; }
.tok-string { color: var(--tok-string); }
.tok-number { color: var(--tok-number); }
.tok-fn { color: var(--tok-fn); }
.tok-type { color: var(--tok-type); }
.tok-decorator { color: var(--tok-decorator); }
.tok-tag { color: var(--tok-tag); }
.tok-attr { color: var(--tok-attr); }
.tok-interp { color: var(--tok-interp); font-weight: 500; }
.tok-prop { color: var(--tok-prop); }


.parse-errors .card-body { padding-top: 16px; }

.parse-list { display: grid; gap: 10px; }
.parse-item {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 12px;
  padding: 14px 16px;
  border-radius: var(--radius);
  border: 1px solid hsl(var(--destructive-border));
  background: hsl(var(--destructive-soft));
}
.parse-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: 9999px;
  color: hsl(var(--destructive));
  background: hsl(var(--background) / 0.8);
  flex: 0 0 auto;
  margin-top: 1px;
}
.parse-icon svg {
  width: 12px;
  height: 12px;
}
.parse-copy { min-width: 0; }
.parse-path {
  font: 12px/1.4 var(--font-mono);
  color: hsl(var(--destructive));
  font-weight: 500;
}
.parse-message {
  margin-top: 6px;
  color: hsl(var(--foreground));
  font-size: 13px;
  line-height: 1.5;
}

`;
