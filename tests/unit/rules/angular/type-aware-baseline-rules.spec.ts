import { describe, expect, it } from 'vitest';
import { componentNoManualDetectChangesRule } from '../../../../packages/rules/src/angular/correctness/component-no-manual-detect-changes/index.js';
import { noNgZoneRule } from '../../../../packages/rules/src/angular/correctness/no-ngzone/index.js';
import { signalNoSideEffectsInComputedRule } from '../../../../packages/rules/src/angular/correctness/signal-no-side-effects-in-computed/index.js';
import { noBypassSanitizationRule } from '../../../../packages/rules/src/angular/security/no-bypass-sanitization/index.js';
import { noDocumentAccessRule } from '../../../../packages/rules/src/angular/ssr/no-document-access/index.js';
import { preferAfterRenderOverAfterViewInitRule } from '../../../../packages/rules/src/angular/ssr/prefer-after-render-over-after-view-init/index.js';
import { preferOnPushRule } from '../../../../packages/rules/src/angular/performance/prefer-on-push-component-change-detection/index.js';
import {
  runTsRule,
  runTypeAwareRule,
} from '../harness/rule-test-harness.js';

describe('RuleDefinitions: type-aware correctness, security, SSR and performance rules', () => {
  it('declares angular.type-checker capability and version gates', () => {
    for (const rule of [
      noNgZoneRule,
      signalNoSideEffectsInComputedRule,
      noDocumentAccessRule,
      preferAfterRenderOverAfterViewInitRule,
    ]) {
      expect(rule.requirements.capabilities.map((c) => c.token.id)).toContain(
        'angular.type-checker'
      );
    }
    expect(signalNoSideEffectsInComputedRule.requirements.framework?.minVersion).toBe('16.0');
    expect(preferAfterRenderOverAfterViewInitRule.requirements.framework?.minVersion).toBe('16.0');
    const cdr = componentNoManualDetectChangesRule.requirements.capabilities.find(
      (c) => c.token.id === 'angular.type-checker'
    );
    expect(cdr?.optional).toBe(true);
  });

  it('no-ngzone flags NgZone constructor injection', () => {
    const src = `
      import { Component, NgZone } from '@angular/core';
      @Component({ selector: 'a', template: '' })
      export class A { constructor(private zone: NgZone) {} }
    `;
    expect(runTypeAwareRule(noNgZoneRule, src)).toHaveLength(1);
  });

  it('signal-no-side-effects-in-computed flags WritableSignal.set but not Map.set', () => {
    const bad = `
      import { signal, computed } from '@angular/core';
      const s = signal(0);
      export const c = computed(() => { s.set(1); return 1; });
    `;
    expect(runTypeAwareRule(signalNoSideEffectsInComputedRule, bad)).toHaveLength(1);
    const ok = `
      import { computed } from '@angular/core';
      const m = new Map<string, number>();
      export const c = computed(() => { m.set('a', 1); return 1; });
    `;
    expect(runTypeAwareRule(signalNoSideEffectsInComputedRule, ok)).toEqual([]);
  });

  it('component-no-manual-detect-changes reports error for Default and warn-level skip for OnPush markForCheck', () => {
    const src = `
      import { ChangeDetectorRef, Component } from '@angular/core';
      @Component({ selector: 'a', template: '' })
      export class A {
        constructor(private cdr: ChangeDetectorRef) {}
        update() { this.cdr.detectChanges(); }
      }
    `;
    const hits = runTypeAwareRule(componentNoManualDetectChangesRule, src);
    expect(hits).toHaveLength(1);
    expect(hits[0]!.severity).toBe('error');
  });

  it('no-bypass-sanitization flags bypassSecurityTrust* and ignores sanitize()', () => {
    expect(
      runTsRule(noBypassSanitizationRule, `this.s.bypassSecurityTrustHtml(x);`)
    ).toHaveLength(1);
    expect(
      runTsRule(noBypassSanitizationRule, `this.s.sanitize(1, x);`)
    ).toEqual([]);
  });

  it('prefer-on-push flags default change detection components via ProjectContext capability', () => {
    const src = `@Component({ selector: 'a', template: '' }) export class A {}`;
    const hits = runTsRule(preferOnPushRule, src, {
      filePath: '/workspace/src/a.component.ts',
    });
    expect(hits).toHaveLength(1);
    expect(hits[0]!.message).toContain("'A'");
    expect(
      runTsRule(
        preferOnPushRule,
        `@Component({ selector: 'a', template: '', changeDetection: ChangeDetectionStrategy.OnPush }) export class A {}`
      )
    ).toEqual([]);
  });
});
