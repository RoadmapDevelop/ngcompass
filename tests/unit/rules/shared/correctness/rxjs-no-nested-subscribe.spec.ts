import { describe, expect, it } from 'vitest';
import { rxjsNoNestedSubscribeRule } from '../../../../../packages/rules/src/shared/correctness/rxjs-no-nested-subscribe/index.js';
import { readRuleFixture, runTsRule } from '../../harness/rule-test-harness.js';

describe('RuleDefinition: rxjs-no-nested-subscribe (shared/correctness)', () => {
  it('declares framework-neutral capabilities and metadata', () => {
    expect(rxjsNoNestedSubscribeRule.id).toBe('rxjs-no-nested-subscribe');
    expect(rxjsNoNestedSubscribeRule.meta.category).toBe('correctness');
    expect(rxjsNoNestedSubscribeRule.meta.defaultSeverity).toBe('warn');
    expect(rxjsNoNestedSubscribeRule.requirements.framework).toBeUndefined();
  });

  it('passes flattened observable fixture', () => {
    const src = readRuleFixture(
      'shared/correctness/rxjs-no-nested-subscribe/valid/flattened.ts'
    );
    expect(runTsRule(rxjsNoNestedSubscribeRule, src)).toEqual([]);
  });

  it('reports nested subscribe in invalid fixture and observer-object callbacks', () => {
    const src = readRuleFixture(
      'shared/correctness/rxjs-no-nested-subscribe/invalid/nested.ts'
    );
    const hits = runTsRule(rxjsNoNestedSubscribeRule, src);
    expect(hits).toHaveLength(1);
    expect(hits[0]!.location.line).toBe(1);
    expect(hits[0]!.suggestion).toContain('switchMap');

    const observerHits = runTsRule(
      rxjsNoNestedSubscribeRule,
      `a$.subscribe({ next: () => { b$.subscribe(() => {}); } });`
    );
    expect(observerHits).toHaveLength(1);
  });
});
