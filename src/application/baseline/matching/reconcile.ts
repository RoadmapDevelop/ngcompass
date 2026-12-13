import type { BaselineFile } from '../../../core/index.js';
import type { ReconcileOutcome, RenameMatch } from '../models/index.js';
import { baseNameOf } from '../paths.js';

interface PartitionedEntries {
  readonly entries: Record<string, Record<string, number>>;
  readonly missingByBaseName: Map<string, string[]>;
}

export function reconcileRenames(
  baseline: BaselineFile,
  scannedKeys: ReadonlySet<string>
): ReconcileOutcome {
  const partitioned = partitionExistingEntries(baseline, scannedKeys);
  if (partitioned.missingByBaseName.size === 0) {
    return {
      entries: partitioned.entries,
      renamed: [],
      unmatchedFiles: [],
      ambiguousFiles: [],
    };
  }

  const candidatesByBaseName = collectCandidates(baseline, scannedKeys);
  return matchMissingEntries(baseline, partitioned, candidatesByBaseName);
}

function partitionExistingEntries(
  baseline: BaselineFile,
  scannedKeys: ReadonlySet<string>
): PartitionedEntries {
  const missingByBaseName = new Map<string, string[]>();
  const entries: Record<string, Record<string, number>> = {};

  for (const fileKey of Object.keys(baseline.entries)) {
    if (scannedKeys.has(fileKey)) {
      entries[fileKey] = { ...baseline.entries[fileKey] };
      continue;
    }
    const baseName = baseNameOf(fileKey);
    const existing = missingByBaseName.get(baseName);
    if (existing) existing.push(fileKey);
    else missingByBaseName.set(baseName, [fileKey]);
  }

  return { entries, missingByBaseName };
}

function matchMissingEntries(
  baseline: BaselineFile,
  partitioned: PartitionedEntries,
  candidatesByBaseName: ReadonlyMap<string, string[]>
): ReconcileOutcome {
  const renamed: RenameMatch[] = [];
  const unmatchedFiles: string[] = [];
  const ambiguousFiles: string[] = [];

  for (const [baseName, missing] of partitioned.missingByBaseName) {
    const candidates = candidatesByBaseName.get(baseName) ?? [];
    if (candidates.length === 0) {
      unmatchedFiles.push(...missing);
      continue;
    }
    if (missing.length > 1 || candidates.length > 1) {
      ambiguousFiles.push(...missing);
      continue;
    }

    const from = missing[0];
    const to = candidates[0];
    partitioned.entries[to] = { ...baseline.entries[from] };
    renamed.push({ from, to });
  }

  return {
    entries: partitioned.entries,
    renamed: renamed.sort(compareRenames),
    unmatchedFiles: unmatchedFiles.sort(),
    ambiguousFiles: ambiguousFiles.sort(),
  };
}

function collectCandidates(
  baseline: BaselineFile,
  scannedKeys: ReadonlySet<string>
): Map<string, string[]> {
  const candidates = new Map<string, string[]>();

  for (const fileKey of scannedKeys) {
    if (baseline.entries[fileKey]) continue;
    const baseName = baseNameOf(fileKey);
    const existing = candidates.get(baseName);
    if (existing) existing.push(fileKey);
    else candidates.set(baseName, [fileKey]);
  }

  return candidates;
}

function compareRenames(a: RenameMatch, b: RenameMatch): number {
  return a.from.localeCompare(b.from);
}
