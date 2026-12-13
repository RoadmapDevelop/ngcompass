import { describe, expect, it, vi } from 'vitest';
import { disableDebug, enableDebug } from '../../../../src/core/index.js';
import {
  createArtifactMetricsCollector,
  formatArtifactMetricsSummary,
} from '../../../../src/analysis/artifacts/artifact-metrics.js';

describe('ArtifactMetricsCollector & debug telemetry (ARC-25)', () => {
  it('tracks memory hits, disk hits, coalesced waits, misses, corruptions, and timing per capability', () => {
    const collector = createArtifactMetricsCollector();

    collector.recordMiss('typescript.ast', 12.5);
    collector.recordMemoryHit('typescript.ast');
    collector.recordCoalescedWait('typescript.ast');
    collector.recordDiskHit('angular.template.ast', 3.2);
    collector.recordMiss('angular.template.ast', 8.4);
    collector.recordCorruption('angular.template.ast');

    const snap = collector.snapshot();
    expect(snap.totalHits).toBe(3);
    expect(snap.totalMemoryHits).toBe(1);
    expect(snap.totalDiskHits).toBe(1);
    expect(snap.totalCoalescedWaits).toBe(1);
    expect(snap.totalMisses).toBe(2);
    expect(snap.totalCorruptions).toBe(1);
    expect(snap.totalMaterializationMs).toBeCloseTo(24.1, 2);

    const tsMetrics = snap.byCapability['typescript.ast'];
    expect(tsMetrics).toEqual({
      capabilityId: 'typescript.ast',
      hits: 2,
      memoryHits: 1,
      diskHits: 0,
      misses: 1,
      coalescedWaits: 1,
      corruptions: 0,
      totalMaterializationMs: 12.5,
      maxMaterializationMs: 12.5,
    });

    const tplMetrics = snap.byCapability['angular.template.ast'];
    expect(tplMetrics?.diskHits).toBe(1);
    expect(tplMetrics?.corruptions).toBe(1);
    expect(tplMetrics?.maxMaterializationMs).toBeCloseTo(8.4, 2);

    const formatted = formatArtifactMetricsSummary(snap, 'run-1');
    expect(formatted[0]).toContain('[run-1] hits=3');
    expect(formatted[1]).toContain('angular.template.ast');
    expect(formatted[2]).toContain('typescript.ast');
  });

  it('produces zero stderr/stdout output when debug mode is disabled and logs when enabled', () => {
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    const stdoutSpy = vi
      .spyOn(process.stdout, 'write')
      .mockImplementation(() => true);

    try {
      const collector = createArtifactMetricsCollector();
      collector.recordMiss('source.text', 1.5);

      disableDebug();
      collector.emitDebugSummary('silent-run');
      expect(consoleErrorSpy).not.toHaveBeenCalled();
      expect(stdoutSpy).not.toHaveBeenCalled();

      enableDebug();
      collector.emitDebugSummary('verbose-run');
      expect(consoleErrorSpy).toHaveBeenCalled();
      expect(stdoutSpy).not.toHaveBeenCalled();
    } finally {
      disableDebug();
      consoleErrorSpy.mockRestore();
      stdoutSpy.mockRestore();
    }
  });
});
