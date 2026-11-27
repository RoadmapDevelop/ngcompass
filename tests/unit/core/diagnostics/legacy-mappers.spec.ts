/**
 * @fileoverview Unit tests for ARC-04 bidirectional legacy compatibility mappers.
 */
import { describe, expect, it } from 'vitest';
import {
  analysisResultToCoreResult,
  coreResultToAnalysisResult,
  diagnosticToRuleFailure,
  diagnosticsToRuleResults,
  ruleFailureToDiagnostic,
  ruleResultsToDiagnostics,
  type AnalysisResult,
  type RuleFailure,
  type RuleResult,
} from '../../../../packages/common/src/index.js';

describe('ARC-04 Bidirectional Legacy Compatibility Mappers', () => {
  it('round-trips a RuleFailure through Diagnostic losslessly', () => {
    const failure: RuleFailure = {
      filePath: 'src/app/dashboard.component.ts',
      message: 'Avoid ngAfterViewInit; use afterNextRender().',
      line: 56,
      column: 3,
      severity: 'error',
      ruleName: 'no-ngafterviewinit',
      fix: 'Replace ngAfterViewInit with afterNextRender().',
      codeExample: 'afterNextRender(() => { ... });',
    };

    const diagnostic = ruleFailureToDiagnostic(failure, {
      category: 'ssr',
      tags: ['ssr', 'modernization'],
      analysisKind: 'syntax',
      taskId: 'task-1',
    });

    expect(diagnostic.ruleId).toBe(failure.ruleName);
    expect(diagnostic.severity).toBe('error');
    expect(diagnostic.category).toBe('ssr');
    expect(diagnostic.suggestion).toBe(failure.fix);
    expect(diagnostic.provenance.codeExample).toBe(failure.codeExample);
    expect(diagnostic.provenance.taskId).toBe('task-1');
    expect(diagnostic.fingerprint).toMatch(/^[0-9a-f]{16}$/);

    const restored = diagnosticToRuleFailure(diagnostic);
    expect(restored).toEqual(failure);
  });

  it('round-trips grouped RuleResult[] preserving rule and taskId grouping', () => {
    const results: readonly RuleResult[] = [
      {
        ruleName: 'no-document-access',
        taskId: 'syntax:file-a',
        failures: [
          {
            filePath: 'src/app/a.ts',
            message: 'Avoid document access.',
            line: 10,
            column: 5,
            severity: 'warn',
            ruleName: 'no-document-access',
          },
        ],
      },
      {
        ruleName: 'rxjs-no-nested-subscribe',
        taskId: 'syntax:file-b',
        failures: [
          {
            filePath: 'src/app/b.ts',
            message: 'Avoid nested subscribe.',
            line: 22,
            column: 7,
            severity: 'warn',
            ruleName: 'rxjs-no-nested-subscribe',
          },
        ],
      },
    ];

    const diagnostics = ruleResultsToDiagnostics(results, (ruleId) =>
      ruleId === 'no-document-access'
        ? { category: 'ssr', analysisKind: 'syntax' }
        : { category: 'reactivity', analysisKind: 'type-aware' }
    );

    expect(diagnostics).toHaveLength(2);
    expect(diagnostics[0]?.category).toBe('ssr');
    expect(diagnostics[1]?.analysisKind).toBe('type-aware');

    const restored = diagnosticsToRuleResults(diagnostics);
    expect(restored).toEqual(results);
  });

  it('round-trips a full AnalysisResult through CoreAnalysisResult losslessly', () => {
    const legacy: AnalysisResult = {
      results: [
        {
          ruleName: 'prefer-on-push-component-change-detection',
          failures: [
            {
              filePath: 'src/app/dashboard.component.ts',
              message: 'Use ChangeDetectionStrategy.OnPush.',
              line: 21,
              column: 1,
              severity: 'error',
              ruleName: 'prefer-on-push-component-change-detection',
            },
          ],
        },
      ],
      parseErrors: [],
      stats: {
        totalFiles: 12,
        totalErrors: 1,
        totalWarnings: 0,
        duration: 145,
        cacheHitRate: 0.75,
      },
    };

    const core = analysisResultToCoreResult(legacy, { frameworkId: 'angular' });
    expect(core.frameworkId).toBe('angular');
    expect(core.stats.totalDiagnostics).toBe(1);
    expect(core.stats.totalInfo).toBe(0);
    expect(core.stats.durationMs).toBe(145);

    const restored = coreResultToAnalysisResult(core);
    expect(restored).toEqual(legacy);
  });

  it('preserves identical fingerprints across repeated conversions', () => {
    const failure: RuleFailure = {
      filePath: 'src/app/item.component.ts',
      message: 'Test message',
      line: 4,
      column: 2,
      severity: 'warn',
      ruleName: 'test-rule',
    };

    const first = ruleFailureToDiagnostic(failure);
    const second = ruleFailureToDiagnostic(diagnosticToRuleFailure(first));
    expect(second.fingerprint).toBe(first.fingerprint);
  });
});
