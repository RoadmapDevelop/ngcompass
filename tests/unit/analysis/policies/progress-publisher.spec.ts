import { describe, expect, it, vi } from 'vitest';

import {
  createProgressPublisher,
  type AnalysisProgressEvent,
} from '../../../../src/analysis/policies/progress-publisher.js';

describe('ProgressPublisher', () => {
  it('emits structured events and forwards legacy callbacks with clamped totals', () => {
    const events: AnalysisProgressEvent[] = [];
    const onProgress = vi.fn();
    const onFileProgress = vi.fn();
    const onNotice = vi.fn();
    const onFileSkipped = vi.fn();

    const publisher = createProgressPublisher({
      totalTasks: 10,
      initialCompleted: 3,
      onProgress,
      onFileProgress,
      onNotice,
      onFileSkipped,
      onEvent: (event) => events.push(event),
    });

    expect(publisher.completedTasks).toBe(3);
    expect(onProgress).toHaveBeenCalledWith(3, 10);

    publisher.startStage('syntax');
    publisher.advance(5);
    publisher.advance(10); // clamps at 10
    publisher.emitNotice('advisory');
    publisher.emitFileSkipped('/workspace/bad.ts');
    publisher.emitFileProgress({
      filePath: '/workspace/a.ts',
      taskCount: 2,
      issueCount: 1,
      errorCount: 1,
      warningCount: 0,
      duration: 4.5,
    });
    publisher.completeStage('syntax', 12.3);

    expect(publisher.completedTasks).toBe(10);
    expect(onProgress).toHaveBeenLastCalledWith(10, 10);
    expect(onNotice).toHaveBeenCalledWith('advisory');
    expect(onFileSkipped).toHaveBeenCalledWith('/workspace/bad.ts');
    expect(onFileProgress).toHaveBeenCalledTimes(1);
    expect(events.map((e) => e.kind)).toEqual([
      'task-progress',
      'stage-start',
      'task-progress',
      'task-progress',
      'notice',
      'file-skipped',
      'file-progress',
      'stage-complete',
    ]);
  });

  it('supports subscribing and unsubscribing listeners cleanly', () => {
    const listener = vi.fn();
    const publisher = createProgressPublisher({ totalTasks: 5 });
    const unsubscribe = publisher.subscribe(listener);

    publisher.advance(2);
    unsubscribe();
    publisher.advance(2);

    expect(listener).toHaveBeenCalledTimes(1);
  });
});
