import { describe, expect, it } from 'vitest';
import { specNoFocusedTestRule } from '../../../../../packages/rules/src/shared/testing/spec-no-focused-test/index.js';
import { readRuleFixture, runTsRule } from '../../harness/rule-test-harness.js';

describe('RuleDefinition: spec-no-focused-test (shared/testing)', () => {
  it('declares minimal framework-neutral capabilities and metadata', () => {
    expect(specNoFocusedTestRule.id).toBe('spec-no-focused-test');
    expect(specNoFocusedTestRule.meta.category).toBe('testing');
    expect(specNoFocusedTestRule.meta.defaultSeverity).toBe('error');
    expect(specNoFocusedTestRule.meta.recommendation).toBeTruthy();
    expect(
      specNoFocusedTestRule.requirements.capabilities.map((c) => c.token.id)
    ).toEqual(['source.text', 'typescript.ast']);
    expect(specNoFocusedTestRule.requirements.framework).toBeUndefined();
  });

  it('passes valid spec fixture', () => {
    const src = readRuleFixture(
      'shared/testing/spec-no-focused-test/valid/normal.spec.ts'
    );
    expect(runTsRule(specNoFocusedTestRule, src, { filePath: '/app/a.spec.ts' })).toEqual([]);
  });

  it('reports focused, disabled, and pending helpers in invalid spec fixture', () => {
    const src = readRuleFixture(
      'shared/testing/spec-no-focused-test/invalid/focused.spec.ts'
    );
    const diagnostics = runTsRule(specNoFocusedTestRule, src, {
      filePath: '/app/a.spec.ts',
    });
    expect(diagnostics).toHaveLength(4);
    expect(diagnostics.map((d) => d.location.line)).toEqual([1, 2, 3, 5]);
    expect(diagnostics[0]!.suggestion).toBe(
      specNoFocusedTestRule.meta.recommendation
    );
  });

  it('ignores non-spec files and flags .only variants in .test.ts files', () => {
    expect(
      runTsRule(specNoFocusedTestRule, `fdescribe('x', () => {});`, {
        filePath: '/app/app.component.ts',
      })
    ).toEqual([]);
    const testHits = runTsRule(
      specNoFocusedTestRule,
      `describe.only('x', () => { it.only('y', () => {}); });`,
      { filePath: '/app/app.test.ts' }
    );
    expect(testHits).toHaveLength(2);
  });
});
