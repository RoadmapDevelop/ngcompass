import { describe, expect, it, vi } from 'vitest';
import { InfrastructureErrorCollector } from '../../../../src/core/index.js';

import {
  classifyExecutionError,
  createFailureIsolationPolicy,
} from '../../../../src/analysis/policies/failure-isolation-policy.js';

describe('FailureIsolationPolicy', () => {
  it('distinguishes user/config, rule, abort, and internal infrastructure errors', () => {
    const configErr = Object.assign(new Error('bad config'), {
      name: 'ConfigError',
    });
    const ruleErr = Object.assign(new Error('rule crashed'), {
      name: 'RuleExecutionError',
    });
    const abortErr = Object.assign(new Error('cancelled'), {
      name: 'AbortError',
    });
    const infraErr = new Error('ENOENT');

    expect(classifyExecutionError(configErr)).toBe('user-config');
    expect(classifyExecutionError(ruleErr)).toBe('rule-failure');
    expect(classifyExecutionError(abortErr)).toBe('aborted');
    expect(classifyExecutionError(infraErr)).toBe('internal-infrastructure');
  });

  it('records isolated batch and cache write failures as recoverable infrastructure errors', () => {
    const collector = new InfrastructureErrorCollector();
    const policy = createFailureIsolationPolicy({ errorCollector: collector });

    policy.recordBatchFailure('/workspace/a.ts', new Error('parse boom'));
    policy.recordCacheWriteFailure(new Error('disk full'));

    expect(collector.errors).toHaveLength(2);
    expect(collector.errors[0].filePath).toBe('/workspace/a.ts');
    expect(collector.errors[0].recoverable).toBe(true);
    expect(collector.errors[1].cause).toContain('disk full');
  });

  it('reports quarantined files with timeout vs crash cause and emits skip/notice hooks', () => {
    const collector = new InfrastructureErrorCollector();
    const onFileSkipped = vi.fn();
    const onNotice = vi.fn();
    const policy = createFailureIsolationPolicy({
      errorCollector: collector,
      onFileSkipped,
      onNotice,
    });

    const timeoutMsg = policy.recordQuarantinedFile({
      filePath: '/workspace/src/slow.ts',
      rootDir: '/workspace',
      reason: 'timeout',
    });
    const crashMsg = policy.recordQuarantinedFile({
      filePath: '/workspace/src/bad.ts',
      rootDir: '/workspace',
      reason: 'crash',
    });

    expect(timeoutMsg).toContain('type-check timed out');
    expect(crashMsg).toContain('type-check failed');
    expect(onFileSkipped).toHaveBeenCalledTimes(2);
    expect(onNotice).toHaveBeenCalledTimes(2);
    expect(collector.errors).toHaveLength(2);
  });
});
