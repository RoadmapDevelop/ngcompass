function buildDomBindingsScript(): string {
  return `  const root = document.documentElement;
  const themeToggle = document.getElementById('themeToggle');
  const searchInput = document.getElementById('searchInput');
  const categorySelect = document.getElementById('categoryFilter');
  const ruleSelect = document.getElementById('ruleFilter');
  const expandAll = document.getElementById('expandAll');
  const collapseAll = document.getElementById('collapseAll');
  const filterButtons = Array.from(document.querySelectorAll('[data-filter]'));
  const fileCards = Array.from(document.querySelectorAll('[data-file-card]'));
  const noResults = document.getElementById('noResults');

  let severityFilter = 'all';`;
}

function buildThemeToggleScript(): string {
  return `  function applyTheme(theme) {
    const nextTheme = theme === 'dark' ? 'dark' : 'light';
    root.dataset.theme = nextTheme;
    if (themeToggle) {
      const targetTheme = nextTheme === 'dark' ? 'light' : 'dark';
      themeToggle.setAttribute('aria-label', 'Switch to ' + targetTheme + ' theme');
      themeToggle.setAttribute('title', 'Switch to ' + targetTheme + ' theme');
    }
    try {
      localStorage.setItem('ngcompass-report-theme', nextTheme);
    } catch {}
  }

  let savedTheme = 'light';
  try {
    savedTheme = localStorage.getItem('ngcompass-report-theme') || 'light';
  } catch {}
  applyTheme(savedTheme);

  if (themeToggle) {
    themeToggle.addEventListener('click', () => {
      applyTheme(root.dataset.theme === 'dark' ? 'light' : 'dark');
    });
  }`;
}

function buildAccordionScript(): string {
  return `  function setOpen(card, open) {
    card.classList.toggle('is-open', open);
  }

  for (const card of fileCards) {
    const toggle = card.querySelector('[data-toggle]');
    if (!toggle) continue;
    toggle.addEventListener('click', () => {
      setOpen(card, !card.classList.contains('is-open'));
    });
  }

  if (expandAll) {
    expandAll.addEventListener('click', () => {
      for (const card of fileCards) setOpen(card, true);
    });
  }

  if (collapseAll) {
    collapseAll.addEventListener('click', () => {
      for (const card of fileCards) setOpen(card, false);
    });
  }`;
}

function buildFilterFunctionScript(): string {
  return `  function applyFilters() {
    const query = (searchInput && 'value' in searchInput ? searchInput.value : '').trim().toLowerCase();
    const categoryFilter = categorySelect && 'value' in categorySelect ? categorySelect.value : 'all';
    const ruleFilter = ruleSelect && 'value' in ruleSelect ? ruleSelect.value : 'all';
    let visibleCount = 0;

    for (const card of fileCards) {
      const issues = Array.from(card.querySelectorAll('.issue'));
      let issueVisibleCount = 0;

      for (const issue of issues) {
        const matchesQuery = !query || (issue.dataset.search || '').includes(query) || (card.dataset.search || '').includes(query);
        const matchesSeverity = severityFilter === 'all'
          || (severityFilter === 'errors' && issue.classList.contains('is-error'))
          || (severityFilter === 'warnings' && issue.classList.contains('is-warning'));
        const matchesCategory = categoryFilter === 'all' || issue.dataset.category === categoryFilter;
        const matchesRule = ruleFilter === 'all' || issue.dataset.rule === ruleFilter;

        const visible = matchesQuery && matchesSeverity && matchesCategory && matchesRule;
        issue.classList.toggle('hidden', !visible);
        if (visible) issueVisibleCount += 1;
      }

      card.classList.toggle('hidden', issueVisibleCount === 0);
      if (issueVisibleCount > 0) visibleCount += 1;
    }

    if (noResults) {
      noResults.classList.toggle('hidden', visibleCount !== 0);
    }
  }`;
}

function buildFilterListenersScript(): string {
  return `  for (const button of filterButtons) {
    button.addEventListener('click', () => {
      const next = button.getAttribute('data-filter') || 'all';
      severityFilter = severityFilter === next ? 'all' : next;
      for (const candidate of filterButtons) {
        candidate.classList.toggle('is-active', candidate.getAttribute('data-filter') === severityFilter);
      }
      applyFilters();
    });
  }

  if (searchInput) {
    searchInput.addEventListener('input', applyFilters);
  }
  if (categorySelect) {
    categorySelect.addEventListener('change', applyFilters);
  }
  if (ruleSelect) {
    ruleSelect.addEventListener('change', applyFilters);
  }

  applyFilters();`;
}

function buildBreakdownPickersScript(): string {
  return `  const ruleRows = Array.from(document.querySelectorAll('[data-pick-rule]'));
  const categoryRows = Array.from(document.querySelectorAll('[data-pick-category]'));

  function syncBreakdownSelection() {
    const activeRule = ruleSelect && 'value' in ruleSelect ? ruleSelect.value : 'all';
    const activeCat = categorySelect && 'value' in categorySelect ? categorySelect.value : 'all';
    for (const row of ruleRows) {
      row.classList.toggle('is-selected', row.getAttribute('data-pick-rule') === activeRule);
    }
    for (const row of categoryRows) {
      row.classList.toggle('is-selected', row.getAttribute('data-pick-category') === activeCat);
    }
  }

  for (const row of ruleRows) {
    row.addEventListener('click', () => {
      if (!ruleSelect || !('value' in ruleSelect)) return;
      const val = row.getAttribute('data-pick-rule') || 'all';
      ruleSelect.value = ruleSelect.value === val ? 'all' : val;
      applyFilters();
      syncBreakdownSelection();
    });
  }
  for (const row of categoryRows) {
    row.addEventListener('click', () => {
      if (!categorySelect || !('value' in categorySelect)) return;
      const val = row.getAttribute('data-pick-category') || 'all';
      categorySelect.value = categorySelect.value === val ? 'all' : val;
      applyFilters();
      syncBreakdownSelection();
    });
  }
  if (categorySelect) categorySelect.addEventListener('change', syncBreakdownSelection);
  if (ruleSelect) ruleSelect.addEventListener('change', syncBreakdownSelection);
  syncBreakdownSelection();`;
}

function buildHighlightHelpersScript(): string {
  return `  const HTML_ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
  function esc(s) {
    return s.replace(/[&<>"]/g, (ch) => HTML_ESC[ch]);
  }
  function tokenize(line, re, classify) {
    re.lastIndex = 0;
    let out = '';
    let last = 0;
    let match;
    while ((match = re.exec(line)) !== null) {
      if (match.index > last) out += esc(line.slice(last, match.index));
      const cls = classify(match[0]);
      out += '<span class="tok-' + cls + '">' + esc(match[0]) + '</span>';
      last = match.index + match[0].length;
    }
    return last < line.length ? out + esc(line.slice(last)) : out;
  }
  const TS_KW = /^(?:import|export|from|const|let|var|function|return|class|interface|type|enum|extends|implements|if|else|for|while|switch|case|default|break|continue|new|try|catch|finally|throw|async|await|readonly|private|public|protected|static|true|false|null|undefined|this|super|of|in|as|typeof|instanceof|void)$/;
  const TS_RE = /(\\/\\/.*$|\\/\\*[\\s\\S]*?\\*\\/|'(?:\\\\.|[^'\\\\])*'|"(?:\\\\.|[^"\\\\])*"|\`(?:\\\\.|[^\`\\\\])*\`|@[A-Za-z_]\\w*|\\b(?:import|export|from|const|let|var|function|return|class|interface|type|enum|extends|implements|if|else|for|while|switch|case|default|break|continue|new|try|catch|finally|throw|async|await|readonly|private|public|protected|static|true|false|null|undefined|this|super|of|in|as|typeof|instanceof|void)\\b|\\b\\d+(?:\\.\\d+)?\\b|\\b[A-Z][A-Za-z0-9_]*\\b|\\b[a-z_$][\\w$]*(?=\\s*\\())/gm;
  const HTML_RE = /(<!--[\\s\\S]*?-->|\\{\\{[\\s\\S]*?\\}\\}|@[a-z]+\\b|<\\/?[A-Za-z][\\w-]*|\\/?\\s*>|'(?:\\\\.|[^'\\\\])*'|"(?:\\\\.|[^"\\\\])*"|(?:\\[\\([\\w.-]+\\)\\]|\\[[\\w.-]+\\]|\\([\\w.-]+\\)|\\*[A-Za-z][\\w-]*|#[A-Za-z][\\w-]*|[a-zA-Z_:][\\w:.-]*)(?=\\s*=))/g;
  const CSS_RE = /(\\/\\*[\\s\\S]*?\\*\\/|\\/\\/.*$|'(?:\\\\.|[^'\\\\])*'|"(?:\\\\.|[^"\\\\])*"|@[a-z-]+|\\b\\d+(?:\\.\\d+)?(?:px|rem|em|%|vh|vw|ms|s|deg)?\\b|[a-z-]+(?=\\s*:)|#[0-9a-fA-F]{3,8}\\b)/gm;`;
}

function buildHighlightRunnerScript(): string {
  return `  function classifyTs(m) {
    if (m.startsWith('//') || m.startsWith('/*')) return 'comment';
    if (m[0] === "'" || m[0] === '"' || m[0] === '\`') return 'string';
    if (m[0] === '@') return 'decorator';
    if (/^\\d/.test(m)) return 'number';
    if (/^[A-Z]/.test(m)) return 'type';
    return TS_KW.test(m) ? 'keyword' : 'fn';
  }
  function classifyHtml(m) {
    if (m.startsWith('<!--')) return 'comment';
    if (m.startsWith('{{')) return 'interp';
    if (m[0] === '@') return 'keyword';
    if (m[0] === "'" || m[0] === '"') return 'string';
    return m[0] === '<' || m.endsWith('>') ? 'tag' : 'attr';
  }
  function classifyCss(m) {
    if (m.startsWith('/*') || m.startsWith('//')) return 'comment';
    if (m[0] === "'" || m[0] === '"') return 'string';
    if (m[0] === '@') return 'keyword';
    return m[0] === '#' || /^\\d/.test(m) ? 'number' : 'prop';
  }
  function highlightCodeBlocks() {
    for (const block of document.querySelectorAll('.source-context')) {
      const lang = block.getAttribute('data-lang') || 'ts';
      const re = lang === 'html' ? HTML_RE : lang === 'css' ? CSS_RE : TS_RE;
      const classify = lang === 'html' ? classifyHtml : lang === 'css' ? classifyCss : classifyTs;
      for (const cell of block.querySelectorAll('.code-text')) {
        const raw = cell.textContent || '';
        if (raw.trim()) cell.innerHTML = tokenize(raw, re, classify);
      }
    }
  }
  highlightCodeBlocks();`;
}

export function buildScript(): string {
  return [
    '',
    '(() => {',
    buildDomBindingsScript(),
    '',
    buildThemeToggleScript(),
    '',
    buildAccordionScript(),
    '',
    buildFilterFunctionScript(),
    '',
    buildFilterListenersScript(),
    '',
    buildBreakdownPickersScript(),
    '',
    buildHighlightHelpersScript(),
    '',
    buildHighlightRunnerScript(),
    '})();',
  ].join('\n');
}
