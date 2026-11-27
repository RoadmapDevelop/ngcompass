import { describe, expect, it } from 'vitest';
import { rxjsRequireTakeUntilDestroyedRule } from '../../../../../packages/rules/src/angular/reactivity/rxjs-require-take-until-destroyed/index.js';
import {
  readRuleFixture,
  runTypeAwareRule,
} from '../../harness/rule-test-harness.js';

describe('RuleDefinition: rxjs-require-takeUntilDestroyed (angular/reactivity)', () => {
  it('declares angular.type-checker capability and Angular 16.0 version gate', () => {
    expect(rxjsRequireTakeUntilDestroyedRule.id).toBe(
      'rxjs-require-takeUntilDestroyed'
    );
    expect(rxjsRequireTakeUntilDestroyedRule.meta.category).toBe('reactivity');
    expect(rxjsRequireTakeUntilDestroyedRule.meta.defaultSeverity).toBe('error');
    expect(rxjsRequireTakeUntilDestroyedRule.requirements.framework).toEqual({
      id: 'angular',
      minVersion: '16.0',
    });
    expect(
      rxjsRequireTakeUntilDestroyedRule.requirements.capabilities.map(
        (c) => c.token.id
      )
    ).toEqual(['source.text', 'typescript.ast', 'angular.type-checker']);
  });

  it('passes valid fixture with takeUntilDestroyed teardown', () => {
    const src = readRuleFixture(
      'angular/reactivity/rxjs-require-take-until-destroyed/valid/with-teardown.component.ts'
    );
    expect(runTypeAwareRule(rxjsRequireTakeUntilDestroyedRule, src)).toEqual([]);
  });

  it('flags bare component subscribe without teardown in invalid fixture', () => {
    const src = readRuleFixture(
      'angular/reactivity/rxjs-require-take-until-destroyed/invalid/missing-teardown.component.ts'
    );
    const diagnostics = runTypeAwareRule(
      rxjsRequireTakeUntilDestroyedRule,
      src
    );
    expect(diagnostics).toHaveLength(1);
    expect(diagnostics[0]!.ruleId).toBe('rxjs-require-takeUntilDestroyed');
    expect(diagnostics[0]!.severity).toBe('error');
    expect(diagnostics[0]!.suggestion).toContain('takeUntilDestroyed()');
  });

  it('skips manual ngOnDestroy unsubscribe() and HTTP auto-completing sources', () => {
    const manualTeardown = `
      import { Component } from '@angular/core';
      import { Observable } from 'rxjs';
      declare const stream$: Observable<number>;
      @Component({ selector: 'app-m', template: '' })
      export class ManualComponent {
        private sub = stream$.subscribe(() => {});
        ngOnDestroy(): void { this.sub.unsubscribe(); }
      }
    `;
    expect(
      runTypeAwareRule(rxjsRequireTakeUntilDestroyedRule, manualTeardown)
    ).toEqual([]);

    const httpSub = `
      import { Component } from '@angular/core';
      import { HttpClient } from '@angular/common/http';
      @Component({ selector: 'app-h', template: '' })
      export class HttpComponent {
        constructor(private http: HttpClient) {}
        load(): void { (this.http.get('/api') as any).subscribe(() => {}); }
      }
    `;
    expect(
      runTypeAwareRule(rxjsRequireTakeUntilDestroyedRule, httpSub)
    ).toEqual([]);
  });
});
