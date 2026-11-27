/**
 * @fileoverview Deterministic diagnostic fingerprinting and canonical ordering.
 */
import { createHash } from 'node:crypto';
import type { Diagnostic, DiagnosticSeverity } from './diagnostic.js';

export interface DiagnosticFingerprintInput {
  readonly ruleId: string;
  readonly severity: DiagnosticSeverity;
  readonly file: string;
  readonly line: number;
  readonly column: number;
  readonly message: string;
}

const SEVERITY_RANK: Readonly<Record<DiagnosticSeverity, number>> = {
  error: 0,
  warn: 1,
  info: 2,
};

/**
 * Normalizes path separators to POSIX forward slashes for cross-platform determinism.
 */
export function normalizeDiagnosticPath(filePath: string): string {
  return filePath.replace(/\\/g, '/');
}

/**
 * Computes a deterministic 16-character SHA-256 hex fingerprint for a diagnostic.
 */
export function computeDiagnosticFingerprint(
  input: DiagnosticFingerprintInput
): string {
  const payload = [
    input.ruleId,
    input.severity,
    normalizeDiagnosticPath(input.file),
    String(input.line),
    String(input.column),
    input.message,
  ].join('|');

  return createHash('sha256').update(payload).digest('hex').slice(0, 16);
}

function compareStrings(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/**
 * Deterministic comparator for canonical diagnostic ordering across workers and platforms.
 */
export function compareDiagnostics(a: Diagnostic, b: Diagnostic): number {
  return (
    compareStrings(
      normalizeDiagnosticPath(a.location.file),
      normalizeDiagnosticPath(b.location.file)
    ) ||
    a.location.line - b.location.line ||
    a.location.column - b.location.column ||
    compareStrings(a.ruleId, b.ruleId) ||
    SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
    compareStrings(a.message, b.message) ||
    compareStrings(a.fingerprint, b.fingerprint)
  );
}

/**
 * Returns a new array of diagnostics sorted in canonical deterministic order.
 */
export function sortDiagnostics(
  diagnostics: readonly Diagnostic[]
): readonly Diagnostic[] {
  return [...diagnostics].sort(compareDiagnostics);
}
