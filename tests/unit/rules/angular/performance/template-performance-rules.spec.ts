import { describe, expect, it } from 'vitest';
import { templateNoArrayLiteralBindingRule } from '../../../../../packages/rules/src/angular/performance/template-no-array-literal-binding/index.js';
import { templateNoCallExpressionRule } from '../../../../../packages/rules/src/angular/performance/template-no-call-expression/index.js';
import { templateNoObjectLiteralBindingRule } from '../../../../../packages/rules/src/angular/performance/template-no-object-literal-binding/index.js';
import { templateTrackByRequiredRule } from '../../../../../packages/rules/src/angular/performance/template-trackby-required/index.js';
import { runTemplateRule } from '../../harness/rule-test-harness.js';

describe('RuleDefinitions: angular/performance template rules (inline + external)', () => {
  it('template-trackby-required flags *ngFor without trackBy and allows trackBy/@for track', () => {
    expect(
      runTemplateRule(
        templateTrackByRequiredRule,
        `<div *ngFor="let item of items">{{ item }}</div>`
      )
    ).toHaveLength(1);
    expect(
      runTemplateRule(
        templateTrackByRequiredRule,
        `<div *ngFor="let item of items; trackBy: trackId">{{ item }}</div>`,
        { inline: true }
      )
    ).toEqual([]);
    expect(
      runTemplateRule(
        templateTrackByRequiredRule,
        `@for (item of items; track item.id) { <div>{{ item }}</div> }`
      )
    ).toEqual([]);
  });

  it('template-no-object-literal-binding and template-no-array-literal-binding flag inline & external literals', () => {
    expect(
      runTemplateRule(
        templateNoObjectLiteralBindingRule,
        `<app-child [cfg]="{ a: 1 }"></app-child>`
      )
    ).toHaveLength(1);
    expect(
      runTemplateRule(
        templateNoArrayLiteralBindingRule,
        `<app-child [list]="[1, 2]"></app-child>`,
        { inline: true }
      )
    ).toHaveLength(1);
  });

  it('template-no-call-expression flags method calls and allows signal reads via crossRef', () => {
    expect(
      runTemplateRule(
        templateNoCallExpressionRule,
        `<div>{{ computeTotal(items) }}</div>`
      )
    ).toHaveLength(1);
    expect(
      runTemplateRule(
        templateNoCallExpressionRule,
        `<div>{{ count() }}</div>`,
        {
          crossRef: {
            componentPath: '/app/demo.component.ts',
            stylePaths: [],
            signalMembers: new Set(['count']),
          },
        }
      )
    ).toEqual([]);
  });
});
