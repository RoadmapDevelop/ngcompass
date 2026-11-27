/**
 * @fileoverview Structured per-capability artifact metrics contracts (ARC-22 / ARC-25).
 */

export interface CapabilityArtifactMetrics {
  readonly capabilityId: string;
  readonly hits: number;
  readonly memoryHits: number;
  readonly diskHits: number;
  readonly misses: number;
  readonly coalescedWaits: number;
  readonly corruptions: number;
  readonly totalMaterializationMs: number;
  readonly maxMaterializationMs: number;
}

export interface ArtifactMetricsSnapshot {
  readonly totalHits: number;
  readonly totalMemoryHits: number;
  readonly totalDiskHits: number;
  readonly totalMisses: number;
  readonly totalCoalescedWaits: number;
  readonly totalCorruptions: number;
  readonly totalMaterializationMs: number;
  readonly byCapability: Readonly<Record<string, CapabilityArtifactMetrics>>;
}
