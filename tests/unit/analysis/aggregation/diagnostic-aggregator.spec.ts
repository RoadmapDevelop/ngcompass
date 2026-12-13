import { describe, expect, it, vi } from 'vitest';
import type { CacheContext } from '../../../../src/infrastructure/index.js';
import type { RuleResult } from '../../../../src/core/index.js';
import type { Task } from '../../../../src/analysis/index.js';

import {
  createDiagnosticAggregator,
  isRuleResult,
  isValidAnalysisResult,
} from '../../../../src/analysis/aggregation/index.js';

function makeSkippedTask(taskId: string, ruleName: string): Task {
  return {
    taskId,
    ruleName,
    filePath: `/workspace/${taskId}.ts`,
    severity: 'warning',
    options: {},
    inputs: { typescript: { path: `/workspace/${taskId}.ts`, hash: 'h', needsAst: false } },
    needsTypeChecker: false,
    needsProjectContext: false,
  } as Task;
}

describe('DiagnosticAggregator', () => {
  it('deterministically sorts results and deduplicates identical failures regardless of input order', () => {
    const aggregator = createDiagnosticAggregator();

    const r1: RuleResult = {
      ruleName: 'z-rule',
      taskId: 't-2',
      failures: [
        { filePath: '/b.ts', line: 10, column: 2, severity: 'warn', message: 'msg-2' },
        { filePath: '/a.ts', line: 3, column: 1, severity: 'error', message: 'msg-1' },
        { filePath: '/a.ts', line: 3, column: 1, severity: 'error', message: 'msg-1' },
      ],
    };
    const r2: RuleResult = {
      ruleName: 'a-rule',
      taskId: 't-1',
      failures: [
        { filePath: '/c.ts', line: 1, column: 1, severity: 'warn', message: 'msg-3' },
      ],
    };

    const outputA = aggregator.aggregate({
      executedResults: [r1, r2],
      skippedResults: [],
      totalTasks: 2,
      startTime: performance.now(),
      stageTimings: [{ stage: 'syntax', durationMs: 5 }],
    });
    const outputB = aggregator.aggregate({
      executedResults: [r2, r1],
      skippedResults: [],
      totalTasks: 2,
      startTime: performance.now(),
      stageTimings: [{ stage: 'syntax', durationMs: 5 }],
    });

    expect(outputA.analysisResult.results).toEqual(outputB.analysisResult.results);
    expect(outputA.analysisResult.results.map((r) => r.ruleName)).toEqual([
      'a-rule',
      'z-rule',
    ]);
    expect(outputA.analysisResult.results[1].failures).toHaveLength(2);
    expect(outputA.analysisResult.results[1].failures[0].filePath).toBe('/a.ts');
    expect(outputA.analysisResult.stats.totalErrors).toBe(1);
    expect(outputA.analysisResult.stats.totalWarnings).toBe(2);
    expect(outputA.stageTimings).toEqual([{ stage: 'syntax', durationMs: 5 }]);
  });

  it('validates precomputed analysis results and rejects malformed entries', () => {
    const aggregator = createDiagnosticAggregator();
    expect(
      isValidAnalysisResult({
        results: [],
        parseErrors: [],
        stats: { totalFiles: 0, totalErrors: 0, totalWarnings: 0, duration: 1 },
      })
    ).toBe(true);
    expect(aggregator.validatePrecomputed({ results: [] })).toBeUndefined();
    expect(isRuleResult({ ruleName: 'ok', failures: [] })).toBe(true);
    expect(isRuleResult({ ruleName: 123 })).toBe(false);
  });

  it('retrieves skipped task results from in-memory map and cache service fallback', async () => {
    const aggregator = createDiagnosticAggregator();
    const cachedA: RuleResult = { ruleName: 'r-a', taskId: 't-a', failures: [] };
    const cachedB: RuleResult = { ruleName: 'r-b', taskId: 't-b', failures: [] };

    const cache = {
      results: {
        getMany: vi.fn().mockResolvedValue(new Map([['t-b', cachedB]])),
      },
    } as unknown as CacheContext;

    const results = await aggregator.retrieveSkippedResults(
      [makeSkippedTask('t-a', 'r-a'), makeSkippedTask('t-b', 'r-b')],
      new Map([['t-a', cachedA]]),
      cache
    );

    expect(results).toHaveLength(2);
    expect(results.map((r) => r.taskId)).toEqual(['t-a', 't-b']);
  });
});
