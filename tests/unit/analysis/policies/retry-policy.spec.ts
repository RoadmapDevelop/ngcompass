import { describe, expect, it } from 'vitest';

import {
  createRetryPolicy,
  decideChunkRecovery,
  executeWithRetry,
} from '../../../../src/analysis/policies/retry-policy.js';

describe('RetryPolicy', () => {
  it('decides abort, done, retry-remaining, and quarantine-first cleanly', () => {
    expect(
      decideChunkRecovery({
        aborted: true,
        fileConcurrency: 4,
        madeProgress: true,
        remainingFiles: ['/a.ts'],
      })
    ).toEqual({ kind: 'abort' });

    expect(
      decideChunkRecovery({
        aborted: false,
        fileConcurrency: 2,
        madeProgress: true,
        remainingFiles: [],
      })
    ).toEqual({ kind: 'done' });

    expect(
      decideChunkRecovery({
        aborted: false,
        fileConcurrency: 2,
        madeProgress: true,
        remainingFiles: ['/a.ts', '/b.ts'],
      })
    ).toEqual({ kind: 'retry-remaining' });

    expect(
      decideChunkRecovery({
        aborted: false,
        fileConcurrency: 1,
        madeProgress: true,
        remainingFiles: ['/poison.ts', '/good.ts'],
      })
    ).toEqual({ kind: 'quarantine-first', filePath: '/poison.ts' });

    expect(
      decideChunkRecovery({
        aborted: false,
        fileConcurrency: 4,
        madeProgress: false,
        remainingFiles: ['/poison.ts'],
      })
    ).toEqual({ kind: 'quarantine-first', filePath: '/poison.ts' });
  });

  it('retries until success and throws when attempts are exhausted', async () => {
    let attempts = 0;
    const value = await executeWithRetry(
      async (attempt) => {
        attempts = attempt;
        if (attempt < 3) throw new Error(`transient-${attempt}`);
        return 'ok';
      },
      { maxAttempts: 3 }
    );
    expect(value).toBe('ok');
    expect(attempts).toBe(3);

    const policy = createRetryPolicy(2);
    let failCount = 0;
    await expect(
      policy.execute(async () => {
        failCount++;
        throw new Error('persistent');
      })
    ).rejects.toThrow('persistent');
    expect(failCount).toBe(2);
  });

  it('stops retrying when shouldRetry returns false or AbortSignal triggers', async () => {
    let tries = 0;
    await expect(
      executeWithRetry(
        async () => {
          tries++;
          throw new Error('fatal');
        },
        { maxAttempts: 5, shouldRetry: () => false }
      )
    ).rejects.toThrow('fatal');
    expect(tries).toBe(1);

    const controller = new AbortController();
    controller.abort(new Error('stopped'));
    await expect(
      executeWithRetry(async () => 'never', {
        maxAttempts: 3,
        signal: controller.signal,
      })
    ).rejects.toThrow('stopped');
  });
});
