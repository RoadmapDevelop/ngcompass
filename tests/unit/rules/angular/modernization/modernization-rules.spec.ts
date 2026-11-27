import { describe, expect, it } from 'vitest';
import {
  angularModernizationRules,
  noContentDecoratorRule,
  noViewDecoratorRule,
  preferInjectRule,
  signalPreferInputSignalRule,
  signalPreferModelRule,
  signalPreferOutputFunctionRule,
} from '../../../../../packages/rules/src/angular/modernization/index.js';
import { runTsRule, runTypeAwareRule } from '../../harness/rule-test-harness.js';

describe('RuleDefinitions: angular modernization domain', () => {
  it('exports all 6 modernization rules with category modern-api and version gates', () => {
    expect(angularModernizationRules).toHaveLength(6);
    for (const rule of angularModernizationRules) {
      expect(rule.meta.category).toBe('modern-api');
    }
    expect(preferInjectRule.requirements.framework?.minVersion).toBe('14.0');
    expect(signalPreferInputSignalRule.requirements.framework?.minVersion).toBe(
      '17.1'
    );
    expect(
      signalPreferOutputFunctionRule.requirements.framework?.minVersion
    ).toBe('17.3');
    expect(signalPreferModelRule.requirements.framework?.minVersion).toBe(
      '17.2'
    );
    expect(noViewDecoratorRule.requirements.framework?.minVersion).toBe('17.2');
    expect(noContentDecoratorRule.requirements.framework?.minVersion).toBe(
      '17.2'
    );
  });

  it('prefer-inject-over-constructor-di flags @Injectable constructor params', () => {
    const src = `
      import { Component, Injectable } from '@angular/core';
      @Injectable() export class Svc {}
      @Component({ selector: 'a', template: '' })
      export class A { constructor(private svc: Svc) {} }
    `;
    expect(runTypeAwareRule(preferInjectRule, src)).toHaveLength(1);
  });

  it('signal-prefer-output-function flags @Output() EventEmitter', () => {
    const src = `
      import { Component, EventEmitter, Output } from '@angular/core';
      @Component({ selector: 'a', template: '' })
      export class A { @Output() done = new EventEmitter<void>(); }
    `;
    expect(runTypeAwareRule(signalPreferOutputFunctionRule, src)).toHaveLength(
      1
    );
  });

  it('syntax modernization rules detect @ViewChild, @ContentChild, and input/outputChange pairs', () => {
    const viewSrc = `
      @Component({ selector: 'a', template: '' })
      export class A { @ViewChild('el') el: unknown; }
    `;
    expect(runTsRule(noViewDecoratorRule, viewSrc)).toHaveLength(1);

    const contentSrc = `
      @Component({ selector: 'a', template: '' })
      export class A { @ContentChild('el') el: unknown; }
    `;
    expect(runTsRule(noContentDecoratorRule, contentSrc)).toHaveLength(1);

    const modelSrc = `
      @Component({ selector: 'a', template: '' })
      export class A { value = input(''); valueChange = output<string>(); }
    `;
    expect(runTsRule(signalPreferModelRule, modelSrc)).toHaveLength(1);
  });
});
