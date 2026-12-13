/**
 * @fileoverview Deterministic JSON golden file loader with explicit opt-in capture mode.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { expect } from 'vitest';
import { REPO_ROOT } from './cli-runner.js';

export const GOLDEN_ROOT = path.join(REPO_ROOT, 'tests', 'contract', 'golden');

function shouldUpdateGoldens(): boolean {
  return process.env.UPDATE_GOLDENS === '1';
}

/**
 * Compares a normalized value against its stored golden JSON file.
 * Fails immediately if the golden is missing or differs unless UPDATE_GOLDENS=1.
 */
export async function expectMatchesGolden(
  goldenName: string,
  actual: unknown
): Promise<void> {
  const goldenPath = path.join(GOLDEN_ROOT, `${goldenName}.json`);
  const serialized = `${JSON.stringify(actual, null, 2)}\n`;

  if (shouldUpdateGoldens()) {
    await fs.mkdir(GOLDEN_ROOT, { recursive: true });
    await fs.writeFile(goldenPath, serialized, 'utf8');
    return;
  }

  let expectedRaw: string;
  try {
    expectedRaw = await fs.readFile(goldenPath, 'utf8');
  } catch {
    throw new Error(
      `Missing golden file: ${goldenPath}. Re-run with UPDATE_GOLDENS=1 only when intentionally initializing goldens.`
    );
  }

  const expected = JSON.parse(expectedRaw) as unknown;
  expect(actual).toEqual(expected);
}
