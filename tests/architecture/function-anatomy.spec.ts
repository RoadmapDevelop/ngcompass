/**
 * @fileoverview Automated Function Anatomy CI gates for FNA-02:
 *  - Blocks new functions exceeding length/params/nesting/complexity/return-type thresholds
 *  - Prevents legacy debt entries from regressing beyond their recorded baseline ceilings
 *  - Enforces a strictly shrinking legacy manifest (fails on stale entries)
 *  - Verifies AST scanner semantics (else-if chains, nested scope resets, exported return types)
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  ANATOMY_THRESHOLDS,
  isAnatomyViolation,
  scanProductionFunctionAnatomy,
  scanSourceTextForAnatomy,
  type FunctionMetrics,
} from './function-anatomy-scanner.js';

const ARCH_DIR = path.dirname(fileURLToPath(import.meta.url));
const MANIFEST_PATH = path.join(ARCH_DIR, 'function-anatomy-exceptions.json');

interface LegacyDebtEntry {
  readonly file: string;
  readonly id: string;
  readonly maxLength: number;
  readonly maxParams: number;
  readonly maxNesting: number;
  readonly maxComplexity: number;
  readonly allowMissingExportedReturnType: boolean;
  readonly targetTicket: string;
}

interface PermanentExceptionEntry {
  readonly file: string;
  readonly id: string;
  readonly rationale: string;
  readonly maxLength?: number;
  readonly maxParams?: number;
  readonly maxNesting?: number;
  readonly maxComplexity?: number;
}

interface FunctionAnatomyManifest {
  readonly permanentExceptions: readonly PermanentExceptionEntry[];
  readonly legacyDebt: readonly LegacyDebtEntry[];
}

function loadManifest(): FunctionAnatomyManifest {
  return JSON.parse(
    readFileSync(MANIFEST_PATH, 'utf8')
  ) as FunctionAnatomyManifest;
}

function makeKey(file: string, id: string): string {
  return `${file}::${id}`;
}

function formatMetrics(metrics: FunctionMetrics): string {
  const parts = [
    `len=${metrics.length}/${ANATOMY_THRESHOLDS.maxLength}`,
    `params=${metrics.params}/${ANATOMY_THRESHOLDS.maxParams}`,
    `nest=${metrics.nesting}/${ANATOMY_THRESHOLDS.maxNesting}`,
    `cc=${metrics.complexity}/${ANATOMY_THRESHOLDS.maxComplexity}`,
  ];
  if (metrics.missingExportedReturnType) parts.push('missingReturnType');
  return parts.join(', ');
}

function checkLegacyCeiling(
  metrics: FunctionMetrics,
  ceiling: LegacyDebtEntry
): string | undefined {
  const exceeded: string[] = [];
  if (metrics.length > ceiling.maxLength) {
    exceeded.push(`len ${metrics.length} > ${ceiling.maxLength}`);
  }
  if (metrics.params > ceiling.maxParams) {
    exceeded.push(`params ${metrics.params} > ${ceiling.maxParams}`);
  }
  if (metrics.nesting > ceiling.maxNesting) {
    exceeded.push(`nest ${metrics.nesting} > ${ceiling.maxNesting}`);
  }
  if (metrics.complexity > ceiling.maxComplexity) {
    exceeded.push(`cc ${metrics.complexity} > ${ceiling.maxComplexity}`);
  }
  if (
    metrics.missingExportedReturnType &&
    !ceiling.allowMissingExportedReturnType
  ) {
    exceeded.push('missing exported return type');
  }
  if (exceeded.length === 0) return undefined;
  return `${metrics.file}:${metrics.line} (${metrics.id}) regressed beyond legacy ceiling [${exceeded.join('; ')}] (${ceiling.targetTicket}).`;
}

function checkPermanentCeiling(
  metrics: FunctionMetrics,
  exception: PermanentExceptionEntry
): string | undefined {
  const exceeded: string[] = [];
  if (exception.maxLength !== undefined && metrics.length > exception.maxLength) {
    exceeded.push(`len ${metrics.length} > ${exception.maxLength}`);
  }
  if (exception.maxParams !== undefined && metrics.params > exception.maxParams) {
    exceeded.push(`params ${metrics.params} > ${exception.maxParams}`);
  }
  if (
    exception.maxNesting !== undefined &&
    metrics.nesting > exception.maxNesting
  ) {
    exceeded.push(`nest ${metrics.nesting} > ${exception.maxNesting}`);
  }
  if (
    exception.maxComplexity !== undefined &&
    metrics.complexity > exception.maxComplexity
  ) {
    exceeded.push(`cc ${metrics.complexity} > ${exception.maxComplexity}`);
  }
  if (exceeded.length === 0) return undefined;
  return `${metrics.file}:${metrics.line} (${metrics.id}) exceeded permanent exception [${exceeded.join('; ')}].`;
}

describe('FNA-02 Function Anatomy Ratchet Gates', () => {
  const allFunctions = scanProductionFunctionAnatomy();
  const manifest = loadManifest();
  const legacyByKey = new Map(
    manifest.legacyDebt.map((entry) => [makeKey(entry.file, entry.id), entry])
  );
  const permanentByKey = new Map(
    manifest.permanentExceptions.map((entry) => [
      makeKey(entry.file, entry.id),
      entry,
    ])
  );

  it('scans a non-empty set of handwritten production functions', () => {
    expect(allFunctions.length).toBeGreaterThan(0);
  });

  it('blocks new function-anatomy violations and prevents legacy regressions', () => {
    const violations: string[] = [];

    for (const fn of allFunctions) {
      if (!isAnatomyViolation(fn)) continue;
      const key = makeKey(fn.file, fn.id);
      const permanent = permanentByKey.get(key);
      if (permanent) {
        const msg = checkPermanentCeiling(fn, permanent);
        if (msg) violations.push(msg);
        continue;
      }

      const legacy = legacyByKey.get(key);
      if (!legacy) {
        violations.push(
          `${fn.file}:${fn.line} (${fn.id}) violates function anatomy (${formatMetrics(fn)}). Refactor per docs/guides/anatomy-of-a-good-function.md.`
        );
        continue;
      }

      const regression = checkLegacyCeiling(fn, legacy);
      if (regression) violations.push(regression);
    }

    expect(violations).toEqual([]);
  });

  it('keeps the legacy debt manifest strictly shrinking (no stale entries)', () => {
    const currentByKey = new Map(
      allFunctions.map((fn) => [makeKey(fn.file, fn.id), fn])
    );
    const stale: string[] = [];

    for (const entry of manifest.legacyDebt) {
      const current = currentByKey.get(makeKey(entry.file, entry.id));
      if (!current) {
        stale.push(
          `${entry.file}::${entry.id} no longer exists; remove it from function-anatomy-exceptions.json (${entry.targetTicket}).`
        );
      } else if (!isAnatomyViolation(current)) {
        stale.push(
          `${entry.file}::${entry.id} is now compliant (${formatMetrics(current)}); remove it from function-anatomy-exceptions.json (${entry.targetTicket}).`
        );
      }
    }

    expect(stale).toEqual([]);
  });

  it('requires a non-empty rationale on every permanent exception', () => {
    const invalid = manifest.permanentExceptions
      .filter((entry) => entry.rationale.trim().length === 0)
      .map((entry) => `${entry.file}::${entry.id}`);

    expect(invalid).toEqual([]);
  });
});

describe('FNA-01 AST Scanner Semantics', () => {
  it('treats flat else-if chains as nesting depth 1', () => {
    const code = `
      export function classify(x: number): string {
        if (x < 0) {
          return 'neg';
        } else if (x === 0) {
          return 'zero';
        } else if (x < 10) {
          return 'small';
        } else {
          return 'large';
        }
      }
    `;
    const [fn] = scanSourceTextForAnatomy('src/core/sample.ts', code);
    expect(fn.nesting).toBe(1);
    expect(fn.complexity).toBe(4);
    expect(isAnatomyViolation(fn)).toBe(false);
  });

  it('flags >3 params, >2 nesting, and missing exported return types', () => {
    const code = `
      export function bad(a: number, b: number, c: number, d: number) {
        if (a > 0) {
          for (let i = 0; i < b; i++) {
            if (c > d) {
              return i;
            }
          }
        }
        return -1;
      }
    `;
    const [fn] = scanSourceTextForAnatomy('src/core/bad.ts', code);
    expect(fn.params).toBe(4);
    expect(fn.nesting).toBe(3);
    expect(fn.missingExportedReturnType).toBe(true);
    expect(isAnatomyViolation(fn)).toBe(true);
  });

  it('resets nesting depth across nested function boundaries', () => {
    const code = `
      export function outer(items: readonly number[]): number[] {
        if (items.length === 0) return [];
        return items.filter((item) => {
          if (item > 0) {
            if (item < 10) return true;
          }
          return false;
        });
      }
    `;
    const results = scanSourceTextForAnatomy('src/core/nested.ts', code);
    expect(results).toHaveLength(2);
    expect(results[0].id).toBe('outer');
    expect(results[0].nesting).toBe(1);
    expect(results[1].id).toBe('outer > filter()');
    expect(results[1].nesting).toBe(2);
  });
});
