import { describe, expect, it } from 'vitest';
import { templatePreferControlFlowRule } from '../../../../../packages/rules/src/angular/template/template-prefer-control-flow/index.js';
import {
  readRuleFixture,
  runTemplateRule,
} from '../../harness/rule-test-harness.js';

describe('RuleDefinition: template-prefer-control-flow (angular/template)', () => {
  it('declares angular.template.ast capability and Angular 17.0 version gate', () => {
    expect(templatePreferControlFlowRule.id).toBe(
      'template-prefer-control-flow'
    );
    expect(templatePreferControlFlowRule.meta.category).toBe('template');
    expect(templatePreferControlFlowRule.meta.defaultSeverity).toBe('warn');
    expect(templatePreferControlFlowRule.requirements.framework).toEqual({
      id: 'angular',
      minVersion: '17.0',
    });
    expect(
      templatePreferControlFlowRule.requirements.capabilities.map(
        (c) => c.token.id
      )
    ).toEqual(['source.text', 'angular.template.ast']);
  });

  it('passes valid modern control flow fixture', () => {
    const html = readRuleFixture(
      'angular/template/template-prefer-control-flow/valid/modern-control-flow.html'
    );
    expect(runTemplateRule(templatePreferControlFlowRule, html)).toEqual([]);
  });

  it('reports legacy directives in external template with accurate file and line spans', () => {
    const html = readRuleFixture(
      'angular/template/template-prefer-control-flow/invalid/legacy-directives.html'
    );
    const diagnostics = runTemplateRule(templatePreferControlFlowRule, html, {
      filePath: '/app/demo.component.ts',
    });
    expect(diagnostics).toHaveLength(2);
    expect(diagnostics[0]!.location.file).toBe('/app/demo.component.html');
    expect(diagnostics[0]!.location.line).toBe(1);
    expect(diagnostics[0]!.message).toContain('@if');
    expect(diagnostics[1]!.location.line).toBe(2);
    expect(diagnostics[1]!.message).toContain('@for');
  });

  it('reports legacy directives inside inline component templates', () => {
    const diagnostics = runTemplateRule(
      templatePreferControlFlowRule,
      `<div [ngSwitch]="mode"><span *ngSwitchDefault>fallback</span></div>`,
      { inline: true, filePath: '/app/inline.component.ts' }
    );
    expect(diagnostics).toHaveLength(2);
    expect(diagnostics[0]!.location.file).toBe('/app/inline.component.ts');
    expect(diagnostics[0]!.message).toContain('@switch');
    expect(diagnostics[1]!.message).toContain('@default');
  });
});
