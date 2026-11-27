/**
 * @fileoverview Per-capability artifact metrics collector & optional debug telemetry (ARC-22 / ARC-25).
 */
import {
  debug,
  type ArtifactMetricsSnapshot,
  type CapabilityArtifactMetrics,
} from '../../core/index.js';

interface MutableCapabilityMetrics {
  hits: number;
  memoryHits: number;
  diskHits: number;
  misses: number;
  coalescedWaits: number;
  corruptions: number;
  totalMaterializationMs: number;
  maxMaterializationMs: number;
}

export interface ArtifactMetricsCollector {
  recordMemoryHit(capabilityId: string): void;
  recordDiskHit(capabilityId: string, durationMs?: number): void;
  recordCoalescedWait(capabilityId: string): void;
  recordMiss(capabilityId: string, durationMs: number): void;
  recordCorruption(capabilityId: string): void;
  snapshot(): ArtifactMetricsSnapshot;
  emitDebugSummary(label?: string): void;
  reset(): void;
}

export function formatArtifactMetricsSummary(
  snap: ArtifactMetricsSnapshot,
  label = 'artifact-store'
): readonly string[] {
  const lines = [
    `[${label}] hits=${snap.totalHits} (mem=${snap.totalMemoryHits}, disk=${snap.totalDiskHits}, coalesced=${snap.totalCoalescedWaits}) misses=${snap.totalMisses} corruptions=${snap.totalCorruptions} totalMs=${snap.totalMaterializationMs.toFixed(2)}`,
  ];
  for (const cap of Object.values(snap.byCapability).sort((a, b) =>
    a.capabilityId.localeCompare(b.capabilityId)
  )) {
    lines.push(
      `  ${cap.capabilityId}: hits=${cap.hits} (mem=${cap.memoryHits}, disk=${cap.diskHits}, coalesced=${cap.coalescedWaits}) misses=${cap.misses} maxMs=${cap.maxMaterializationMs.toFixed(2)} totalMs=${cap.totalMaterializationMs.toFixed(2)}`
    );
  }
  return lines;
}

function getOrCreateBucket(
  map: Map<string, MutableCapabilityMetrics>,
  capabilityId: string
): MutableCapabilityMetrics {
  let bucket = map.get(capabilityId);
  if (!bucket) {
    bucket = {
      hits: 0,
      memoryHits: 0,
      diskHits: 0,
      misses: 0,
      coalescedWaits: 0,
      corruptions: 0,
      totalMaterializationMs: 0,
      maxMaterializationMs: 0,
    };
    map.set(capabilityId, bucket);
  }
  return bucket;
}

export function createArtifactMetricsCollector(): ArtifactMetricsCollector {
  const byCapability = new Map<string, MutableCapabilityMetrics>();

  const snapshot = (): ArtifactMetricsSnapshot => {
    let totalHits = 0;
    let totalMemoryHits = 0;
    let totalDiskHits = 0;
    let totalMisses = 0;
    let totalCoalescedWaits = 0;
    let totalCorruptions = 0;
    let totalMaterializationMs = 0;
    const entries: Record<string, CapabilityArtifactMetrics> = {};

    for (const [capabilityId, m] of byCapability.entries()) {
      totalHits += m.hits;
      totalMemoryHits += m.memoryHits;
      totalDiskHits += m.diskHits;
      totalMisses += m.misses;
      totalCoalescedWaits += m.coalescedWaits;
      totalCorruptions += m.corruptions;
      totalMaterializationMs += m.totalMaterializationMs;
      entries[capabilityId] = Object.freeze({
        capabilityId,
        hits: m.hits,
        memoryHits: m.memoryHits,
        diskHits: m.diskHits,
        misses: m.misses,
        coalescedWaits: m.coalescedWaits,
        corruptions: m.corruptions,
        totalMaterializationMs: m.totalMaterializationMs,
        maxMaterializationMs: m.maxMaterializationMs,
      });
    }

    return Object.freeze({
      totalHits,
      totalMemoryHits,
      totalDiskHits,
      totalMisses,
      totalCoalescedWaits,
      totalCorruptions,
      totalMaterializationMs,
      byCapability: Object.freeze(entries),
    });
  };

  return {
    recordMemoryHit(capabilityId: string): void {
      const m = getOrCreateBucket(byCapability, capabilityId);
      m.hits++;
      m.memoryHits++;
    },
    recordDiskHit(capabilityId: string, durationMs = 0): void {
      const m = getOrCreateBucket(byCapability, capabilityId);
      m.hits++;
      m.diskHits++;
      m.totalMaterializationMs += durationMs;
      if (durationMs > m.maxMaterializationMs) {
        m.maxMaterializationMs = durationMs;
      }
    },
    recordCoalescedWait(capabilityId: string): void {
      const m = getOrCreateBucket(byCapability, capabilityId);
      m.hits++;
      m.coalescedWaits++;
    },
    recordMiss(capabilityId: string, durationMs: number): void {
      const m = getOrCreateBucket(byCapability, capabilityId);
      m.misses++;
      m.totalMaterializationMs += durationMs;
      if (durationMs > m.maxMaterializationMs) {
        m.maxMaterializationMs = durationMs;
      }
    },
    recordCorruption(capabilityId: string): void {
      const m = getOrCreateBucket(byCapability, capabilityId);
      m.corruptions++;
    },
    snapshot,
    emitDebugSummary(label = 'artifact-store'): void {
      for (const line of formatArtifactMetricsSummary(snapshot(), label)) {
        debug('engine', line);
      }
    },
    reset(): void {
      byCapability.clear();
    },
  };
}
