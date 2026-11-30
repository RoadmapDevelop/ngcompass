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

function addMaterializationDuration(
  bucket: MutableCapabilityMetrics,
  durationMs: number
): void {
  bucket.totalMaterializationMs += durationMs;
  if (durationMs > bucket.maxMaterializationMs) {
    bucket.maxMaterializationMs = durationMs;
  }
}

function freezeCapabilityMetrics(
  capabilityId: string,
  m: MutableCapabilityMetrics
): CapabilityArtifactMetrics {
  return Object.freeze({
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

function buildMetricsSnapshot(
  byCapability: ReadonlyMap<string, MutableCapabilityMetrics>
): ArtifactMetricsSnapshot {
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
    entries[capabilityId] = freezeCapabilityMetrics(capabilityId, m);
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
}

function recordMemoryHit(
  byCapability: Map<string, MutableCapabilityMetrics>,
  capabilityId: string
): void {
  const m = getOrCreateBucket(byCapability, capabilityId);
  m.hits++;
  m.memoryHits++;
}

function recordDiskHit(
  byCapability: Map<string, MutableCapabilityMetrics>,
  capabilityId: string,
  durationMs: number
): void {
  const m = getOrCreateBucket(byCapability, capabilityId);
  m.hits++;
  m.diskHits++;
  addMaterializationDuration(m, durationMs);
}

function recordCoalescedWait(
  byCapability: Map<string, MutableCapabilityMetrics>,
  capabilityId: string
): void {
  const m = getOrCreateBucket(byCapability, capabilityId);
  m.hits++;
  m.coalescedWaits++;
}

function recordMiss(
  byCapability: Map<string, MutableCapabilityMetrics>,
  capabilityId: string,
  durationMs: number
): void {
  const m = getOrCreateBucket(byCapability, capabilityId);
  m.misses++;
  addMaterializationDuration(m, durationMs);
}

function emitMetricsDebugSummary(
  byCapability: ReadonlyMap<string, MutableCapabilityMetrics>,
  label: string
): void {
  for (const line of formatArtifactMetricsSummary(buildMetricsSnapshot(byCapability), label)) {
    debug('engine', line);
  }
}

export function createArtifactMetricsCollector(): ArtifactMetricsCollector {
  const byCapability = new Map<string, MutableCapabilityMetrics>();

  return {
    recordMemoryHit: (capabilityId) => recordMemoryHit(byCapability, capabilityId),
    recordDiskHit: (capabilityId, durationMs = 0) =>
      recordDiskHit(byCapability, capabilityId, durationMs),
    recordCoalescedWait: (capabilityId) => recordCoalescedWait(byCapability, capabilityId),
    recordMiss: (capabilityId, durationMs) => recordMiss(byCapability, capabilityId, durationMs),
    recordCorruption: (capabilityId) => {
      getOrCreateBucket(byCapability, capabilityId).corruptions++;
    },
    snapshot: () => buildMetricsSnapshot(byCapability),
    emitDebugSummary: (label = 'artifact-store') =>
      emitMetricsDebugSummary(byCapability, label),
    reset: () => byCapability.clear(),
  };
}
