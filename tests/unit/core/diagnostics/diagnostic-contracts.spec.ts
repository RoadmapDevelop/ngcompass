/**
 * @fileoverview Unit tests for ARC-04 core diagnostic fingerprinting and canonical sorting.
 */
import { describe, expect, it } from 'vitest';
import {
  compareDiagnostics,
  computeDiagnosticFingerprint,
  normalizeDiagnosticPath,
  sortDiagnostics,
  type Diagnostic,
} from '../../../../packages/common/src/index.js';

function makeDiagnostic(overrides: Partial<Diagnostic> = {}): Diagnostic {
  const location = overrides.location ?? {
    file: 'src/app/dashboard.component.ts',
    line: 12,
    column: 4,
  };
  const ruleId = overrides.ruleId ?? 'no-document-access';
  const severity = overrides.severity ?? 'warn';
  const message = overrides.message ?? 'Avoid direct document access.';

  return {
    fingerprint:
      overrides.fingerprint ??
      computeDiagnosticFingerprint({
        ruleId,
        severity,
        file: location.file,
        line: location.line,
        column: location.column,
        message,
      }),
    ruleId,
    severity,
    category: overrides.category ?? 'ssr',
    tags: overrides.tags ?? ['ssr'],
    confidence: overrides.confidence ?? 'high',
    analysisKind: overrides.analysisKind ?? 'syntax',
    message,
    location,
    relatedLocations: overrides.relatedLocations ?? [],
    provenance: overrides.provenance ?? { engine: 'ngcompass' },
  };
}

describe('ARC-04 Diagnostic Fingerprinting', () => {
  it('normalizes Windows and POSIX paths to identical deterministic fingerprints', () => {
    const winFp = computeDiagnosticFingerprint({
      ruleId: 'no-document-access',
      severity: 'warn',
      file: 'src\\app\\dashboard.component.ts',
      line: 57,
      column: 16,
      message: 'Direct access to `document` can run during SSR.',
    });
    const posixFp = computeDiagnosticFingerprint({
      ruleId: 'no-document-access',
      severity: 'warn',
      file: 'src/app/dashboard.component.ts',
      line: 57,
      column: 16,
      message: 'Direct access to `document` can run during SSR.',
    });

    expect(normalizeDiagnosticPath('src\\app\\a.ts')).toBe('src/app/a.ts');
    expect(winFp).toBe(posixFp);
    expect(winFp).toMatch(/^[0-9a-f]{16}$/);
  });

  it('changes fingerprint when ruleId, location, severity, or message changes', () => {
    const base = {
      ruleId: 'no-document-access',
      severity: 'warn' as const,
      file: 'src/app/a.ts',
      line: 10,
      column: 2,
      message: 'msg',
    };
    const fpBase = computeDiagnosticFingerprint(base);

    expect(computeDiagnosticFingerprint({ ...base, ruleId: 'other' })).not.toBe(fpBase);
    expect(computeDiagnosticFingerprint({ ...base, severity: 'error' })).not.toBe(fpBase);
    expect(computeDiagnosticFingerprint({ ...base, line: 11 })).not.toBe(fpBase);
    expect(computeDiagnosticFingerprint({ ...base, column: 3 })).not.toBe(fpBase);
    expect(computeDiagnosticFingerprint({ ...base, message: 'msg2' })).not.toBe(fpBase);
  });
});

describe('ARC-04 Canonical Diagnostic Sorting', () => {
  it('sorts diagnostics deterministically by file, line, column, ruleId, and severity without mutating input', () => {
    const d1 = makeDiagnostic({
      location: { file: 'src/b.ts', line: 5, column: 1 },
      ruleId: 'rule-b',
      severity: 'warn',
    });
    const d2 = makeDiagnostic({
      location: { file: 'src/a.ts', line: 10, column: 2 },
      ruleId: 'rule-z',
      severity: 'warn',
    });
    const d3 = makeDiagnostic({
      location: { file: 'src/a.ts', line: 10, column: 2 },
      ruleId: 'rule-a',
      severity: 'error',
    });
    const d4 = makeDiagnostic({
      location: { file: 'src/a.ts', line: 3, column: 1 },
      ruleId: 'rule-c',
      severity: 'info',
    });

    const input = [d1, d2, d3, d4];
    const sorted = sortDiagnostics(input);

    expect(input[0]).toBe(d1);
    expect(sorted).toEqual([d4, d3, d2, d1]);
    expect(compareDiagnostics(d3, d2)).toBeLessThan(0);
  });
});
