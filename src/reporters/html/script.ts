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
    '})();',
  ].join('\n');
}
