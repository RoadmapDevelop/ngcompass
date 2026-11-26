/**
 * @fileoverview Automated structure CI gates for ARC-03:
 *  - 300-physical-line review gate with shrinking legacy exception manifest
 *  - Grab-bag filename blocker (utils.ts, helpers.ts, common.ts, manager.ts)
 *  - Strict src/ vs tests/ separation
 */
import { describe, expect, it } from 'vitest';
import {
  collectProductionDirectories,
  collectProductionSourceFiles,
  loadLegacyExceptions,
} from './source-scanner.js';

const MAX_PHYSICAL_LINES = 300;
const GRAB_BAG_FILE_RE = /^(utils|helpers|common|manager)\.ts$/i;
const TEST_FILE_IN_SRC_RE = /\.(spec|test)\.ts$/i;
const FORBIDDEN_SRC_DIR_NAMES = new Set(['fixtures', '__tests__', '__mocks__']);

describe('ARC-03 Structure Gates', () => {
  const sourceFiles = collectProductionSourceFiles();
  const sourceDirs = collectProductionDirectories();
  const manifest = loadLegacyExceptions();

  it('scans a non-empty set of handwritten production TypeScript files', () => {
    expect(sourceFiles.length).toBeGreaterThan(0);
  });

  it('enforces the 300-physical-line gate and prevents legacy oversized files from growing', () => {
    const allowedByFile = new Map(
      manifest.oversizedFiles.map((entry) => [entry.file, entry])
    );
    const violations: string[] = [];

    for (const file of sourceFiles) {
      if (file.physicalLines <= MAX_PHYSICAL_LINES) continue;
      const exception = allowedByFile.get(file.relativePath);
      if (!exception) {
        violations.push(
          `${file.relativePath} has ${file.physicalLines} lines (limit ${MAX_PHYSICAL_LINES}); split it before merging.`
        );
      } else if (file.physicalLines > exception.maxLines) {
        violations.push(
          `${file.relativePath} grew to ${file.physicalLines} lines (legacy ceiling ${exception.maxLines}, target ${exception.targetTicket}).`
        );
      }
    }

    expect(violations).toEqual([]);
  });

  it('keeps the oversized-files legacy manifest strictly shrinking (no stale entries)', () => {
    const fileByPath = new Map(sourceFiles.map((f) => [f.relativePath, f]));
    const stale: string[] = [];

    for (const entry of manifest.oversizedFiles) {
      const current = fileByPath.get(entry.file);
      if (!current) {
        stale.push(
          `${entry.file} no longer exists; remove it from legacy-exceptions.json (${entry.targetTicket}).`
        );
      } else if (current.physicalLines <= MAX_PHYSICAL_LINES) {
        stale.push(
          `${entry.file} is now ${current.physicalLines} lines (≤${MAX_PHYSICAL_LINES}); remove it from legacy-exceptions.json (${entry.targetTicket}).`
        );
      }
    }

    expect(stale).toEqual([]);
  });

  it('blocks new grab-bag modules (utils.ts, helpers.ts, common.ts, manager.ts)', () => {
    const allowedGrabBags = new Set(manifest.grabBagFiles.map((e) => e.file));
    const violations: string[] = [];

    for (const file of sourceFiles) {
      if (!GRAB_BAG_FILE_RE.test(file.fileName)) continue;
      if (!allowedGrabBags.has(file.relativePath)) {
        violations.push(
          `${file.relativePath} uses forbidden grab-bag filename "${file.fileName}". Use a domain-specific name.`
        );
      }
    }

    const filePaths = new Set(sourceFiles.map((f) => f.relativePath));
    for (const entry of manifest.grabBagFiles) {
      if (!filePaths.has(entry.file)) {
        violations.push(
          `Stale grabBagFiles entry "${entry.file}" no longer exists; remove it from legacy-exceptions.json (${entry.targetTicket}).`
        );
      }
    }

    expect(violations).toEqual([]);
  });

  it('enforces strict src/ vs tests/ separation (no test files or fixtures inside src/)', () => {
    const violations: string[] = [];

    for (const file of sourceFiles) {
      if (TEST_FILE_IN_SRC_RE.test(file.fileName)) {
        violations.push(
          `${file.relativePath} is a test file inside production src/; move it under tests/.`
        );
      }
    }

    for (const dir of sourceDirs) {
      const baseName = dir.split('/').pop() ?? '';
      if (FORBIDDEN_SRC_DIR_NAMES.has(baseName)) {
        violations.push(
          `${dir} is a test/fixture directory inside production src/; move it under tests/.`
        );
      }
    }

    expect(violations).toEqual([]);
  });
});
