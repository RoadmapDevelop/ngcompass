import { describe, expect, it } from 'vitest';
import {
  noDetectChangesTestingRule,
  noNgZoneTestingRule,
  noZoneJsTestingFunctionsRule,
} from '../../../../../packages/rules/src/angular/testing/index.js';
import { runTsRule } from '../../harness/rule-test-harness.js';

describe('RuleDefinitions: angular/testing zoneless rules', () => {
  it('no-detectchanges-testing flags fixture.detectChanges() only in spec files', () => {
    const specHits = runTsRule(
      noDetectChangesTestingRule,
      `it('renders', () => { fixture.detectChanges(); });`,
      { filePath: '/app/demo.component.spec.ts' }
    );
    expect(specHits).toHaveLength(1);
    expect(specHits[0]!.ruleId).toBe('no-detectchanges-testing');

    expect(
      runTsRule(noDetectChangesTestingRule, `fixture.detectChanges();`, {
        filePath: '/app/demo.component.ts',
      })
    ).toEqual([]);
    expect(
      runTsRule(noDetectChangesTestingRule, `await fixture.whenStable();`, {
        filePath: '/app/demo.component.spec.ts',
      })
    ).toEqual([]);
  });

  it('no-ngzone-testing flags fixture.ngZone once per spec file without module WeakSet', () => {
    const src = `it('a', () => { fixture.ngZone?.run(() => {}); });`;
    const hits = runTsRule(noNgZoneTestingRule, src, {
      filePath: '/app/demo.component.spec.ts',
    });
    expect(hits).toHaveLength(1);
    expect(hits[0]!.ruleId).toBe('no-ngzone-testing');
    expect(
      runTsRule(noNgZoneTestingRule, src, { filePath: '/app/demo.component.ts' })
    ).toEqual([]);
  });

  it('no-zonejs-testing-functions flags fakeAsync/tick/waitForAsync and allows async/await', () => {
    const hits = runTsRule(
      noZoneJsTestingFunctionsRule,
      `it('x', fakeAsync(() => { tick(10); flush(); }));`,
      { filePath: '/app/demo.component.spec.ts' }
    );
    expect(hits).toHaveLength(3);
    expect(
      runTsRule(
        noZoneJsTestingFunctionsRule,
        `it('x', async () => { await fixture.whenStable(); });`,
        { filePath: '/app/demo.component.spec.ts' }
      )
    ).toEqual([]);
  });
});
