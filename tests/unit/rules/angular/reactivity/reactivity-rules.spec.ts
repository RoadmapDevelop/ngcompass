import { describe, expect, it } from 'vitest';
import {
  angularReactivityRules,
  rxjsAvoidSubjectRule,
  rxjsNoSubscribeInComponentRule,
  rxjsPreferToSignalRule,
  signalAvoidUntrackedRule,
  signalPreferComputedRule,
  toSignalRequireInitialValueRule,
} from '../../../../../packages/rules/src/angular/reactivity/index.js';
import { runTsRule, runTypeAwareRule } from '../../harness/rule-test-harness.js';

describe('RuleDefinitions: angular reactivity domain', () => {
  it('exports all 7 reactivity rules with declared capabilities and version gates', () => {
    expect(angularReactivityRules).toHaveLength(7);
    expect(
      rxjsNoSubscribeInComponentRule.requirements.capabilities.map(
        (c) => c.token.id
      )
    ).toEqual(
      expect.arrayContaining(['angular.type-checker', 'angular.project'])
    );
    const subjectTypeCap = rxjsAvoidSubjectRule.requirements.capabilities.find(
      (c) => c.token.id === 'angular.type-checker'
    );
    expect(subjectTypeCap?.optional).toBe(true);
    expect(rxjsPreferToSignalRule.requirements.framework?.minVersion).toBe(
      '16.0'
    );
    expect(
      toSignalRequireInitialValueRule.requirements.framework?.minVersion
    ).toBe('16.0');
    expect(signalPreferComputedRule.requirements.framework?.minVersion).toBe(
      '16.0'
    );
    expect(signalAvoidUntrackedRule.requirements.framework?.minVersion).toBe(
      '16.0'
    );
  });

  it('rxjs-no-subscribe-in-component flags bare subscribe() in Component and ignores take(1)', () => {
    const bad = `
      import { Component } from '@angular/core';
      import { Observable } from 'rxjs';
      declare const source$: Observable<number>;
      @Component({ selector: 'a', template: '' })
      export class A { init() { source$.subscribe(() => {}); } }
    `;
    expect(runTypeAwareRule(rxjsNoSubscribeInComponentRule, bad)).toHaveLength(
      1
    );

    const ok = `
      import { Component } from '@angular/core';
      import { Observable, take } from 'rxjs';
      declare const source$: Observable<number>;
      @Component({ selector: 'a', template: '' })
      export class A { init() { source$.pipe(take(1)).subscribe(() => {}); } }
    `;
    expect(runTypeAwareRule(rxjsNoSubscribeInComponentRule, ok)).toEqual([]);
  });

  it('signal-prefer-computed-over-sync-effect flags sync signal write in effect()', () => {
    const bad = `
      import { effect, Signal, WritableSignal } from '@angular/core';
      declare const count: Signal<number>;
      declare const derived: WritableSignal<number>;
      export const e = effect(() => { derived.set(count()); });
    `;
    const hits = runTypeAwareRule(signalPreferComputedRule, bad);
    expect(hits).toHaveLength(1);
    expect(hits[0]!.ruleId).toBe('signal-prefer-computed-over-sync-effect');
  });

  it('toSignal-require-initialValue and signal-avoid-untracked-overuse run on syntax harness', () => {
    expect(
      runTsRule(toSignalRequireInitialValueRule, `const s = toSignal(obs$);`)
    ).toHaveLength(1);
    expect(
      runTsRule(
        toSignalRequireInitialValueRule,
        `const s = toSignal(obs$, { initialValue: 0 });`
      )
    ).toEqual([]);

    expect(
      runTsRule(signalAvoidUntrackedRule, `const v = untracked(() => x());`)
    ).toHaveLength(1);
    expect(
      runTsRule(
        signalAvoidUntrackedRule,
        `afterNextRender(() => { untracked(() => x()); });`
      )
    ).toEqual([]);
  });
});
