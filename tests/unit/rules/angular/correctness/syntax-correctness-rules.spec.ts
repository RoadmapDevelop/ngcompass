import { describe, expect, it } from 'vitest';
import { noChangeDetectorRefRule } from '../../../../../packages/rules/src/angular/correctness/no-changedetectorref/index.js';
import { noDirectiveAccessorRule } from '../../../../../packages/rules/src/angular/correctness/no-directive-accessor/index.js';
import { noDirectiveWritablePropertyRule } from '../../../../../packages/rules/src/angular/correctness/no-directive-writable-property/index.js';
import { noProvideZoneChangeDetectionRule } from '../../../../../packages/rules/src/angular/correctness/no-providezonechangedetection/index.js';
import { noReactiveFormsRule } from '../../../../../packages/rules/src/angular/correctness/no-reactive-forms/index.js';
import { noZoneJsImportRule } from '../../../../../packages/rules/src/angular/correctness/no-zonejs-import/index.js';
import { signalEffectDestroyScopedRule } from '../../../../../packages/rules/src/angular/correctness/signal-effect-must-be-destroy-scoped/index.js';
import { runTsRule } from '../../harness/rule-test-harness.js';

describe('RuleDefinitions: angular/correctness syntax rules', () => {
  it('no-changedetectorref flags inject(ChangeDetectorRef) only', () => {
    expect(
      runTsRule(noChangeDetectorRefRule, `const cdr = inject(ChangeDetectorRef);`)
    ).toHaveLength(1);
    expect(
      runTsRule(noChangeDetectorRefRule, `const svc = inject(DataService);`)
    ).toEqual([]);
  });

  it('no-directive-accessor flags public/protected accessors in components and ignores private', () => {
    expect(
      runTsRule(
        noDirectiveAccessorRule,
        `@Component({ selector: 'a', template: '' }) export class A { get x() { return 1; } private get y() { return 2; } }`
      )
    ).toHaveLength(1);
    expect(
      runTsRule(
        noDirectiveAccessorRule,
        `@Injectable() export class S { get x() { return 1; } }`
      )
    ).toEqual([]);
  });

  it('no-directive-writable-property flags mutable public fields and allows readonly/private', () => {
    expect(
      runTsRule(
        noDirectiveWritablePropertyRule,
        `@Component({ selector: 'a', template: '' }) export class A { name = 'x'; readonly count = signal(0); private id = 1; }`
      )
    ).toHaveLength(1);
  });

  it('no-providezonechangedetection flags provideZoneChangeDetection() and allows zoneless provider', () => {
    expect(
      runTsRule(
        noProvideZoneChangeDetectionRule,
        `export const cfg = { providers: [provideZoneChangeDetection()] };`
      )
    ).toHaveLength(1);
    expect(
      runTsRule(
        noProvideZoneChangeDetectionRule,
        `export const cfg = { providers: [provideZonelessChangeDetection()] };`
      )
    ).toEqual([]);
  });

  it('no-reactive-forms flags legacy form constructors and allows non-form classes', () => {
    expect(
      runTsRule(
        noReactiveFormsRule,
        `const f = new FormGroup({ name: new FormControl('') });`
      )
    ).toHaveLength(2);
    expect(runTsRule(noReactiveFormsRule, `const d = new Map();`)).toEqual([]);
  });

  it('no-zonejs-import flags zone.js and zone.js/* imports only', () => {
    expect(
      runTsRule(noZoneJsImportRule, `import 'zone.js';\nimport 'zone.js/testing';`)
    ).toHaveLength(2);
    expect(
      runTsRule(noZoneJsImportRule, `import { signal } from '@angular/core';`)
    ).toEqual([]);
  });

  it('signal-effect-must-be-destroy-scoped flags unscoped effect() in methods and allows constructor/injector/manualCleanup', () => {
    const invalid = `@Component({ selector: 'a', template: '' }) export class A { ngOnInit() { effect(() => {}); } }`;
    expect(runTsRule(signalEffectDestroyScopedRule, invalid)).toHaveLength(1);

    const valid = `@Component({ selector: 'a', template: '' }) export class A {
      constructor() { effect(() => {}); }
      init() { effect(() => {}, { injector: this.inj }); effect(() => {}, { manualCleanup: true }); }
    }`;
    expect(runTsRule(signalEffectDestroyScopedRule, valid)).toEqual([]);
  });
});
