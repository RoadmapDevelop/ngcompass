import { describe, expect, it } from 'vitest';
import {
  templateNoAsyncPipeDuplicationRule,
  templateNoAsyncPipeRule,
} from '../../../../../packages/rules/src/angular/template/index.js';
import { templateNoUnsafeBindingsRule } from '../../../../../packages/rules/src/angular/security/template-no-unsafe-bindings/index.js';
import { runTemplateRule } from '../../harness/rule-test-harness.js';

describe('RuleDefinitions: template async-pipe & unsafe-bindings (inline + external)', () => {
  it('template-no-async-pipe flags both external and inline async pipes', () => {
    expect(
      runTemplateRule(templateNoAsyncPipeRule, `<div>{{ user$ | async }}</div>`)
    ).toHaveLength(1);
    expect(
      runTemplateRule(templateNoAsyncPipeRule, `<div>{{ user$ | async }}</div>`, {
        inline: true,
      })
    ).toHaveLength(1);
    expect(
      runTemplateRule(templateNoAsyncPipeRule, `<div>{{ user() }}</div>`)
    ).toEqual([]);
  });

  it('template-no-async-pipe-duplication tracks seen observables per visitor with zero global state', () => {
    const html = `<div>{{ user$ | async }}</div><span>{{ user$ | async }}</span>`;
    expect(runTemplateRule(templateNoAsyncPipeDuplicationRule, html)).toHaveLength(1);
    expect(
      runTemplateRule(templateNoAsyncPipeDuplicationRule, html, { inline: true })
    ).toHaveLength(1);
    expect(
      runTemplateRule(
        templateNoAsyncPipeDuplicationRule,
        `<div>{{ user$ | async }}</div>`
      )
    ).toEqual([]);
  });

  it('template-no-unsafe-bindings flags raw [innerHTML] and allows sanitized bindings', () => {
    expect(
      runTemplateRule(templateNoUnsafeBindingsRule, `<div [innerHTML]="raw"></div>`)
    ).toHaveLength(1);
    expect(
      runTemplateRule(
        templateNoUnsafeBindingsRule,
        `<div [innerHTML]="raw | safeHtml"></div>`,
        { inline: true }
      )
    ).toEqual([]);
  });
});
