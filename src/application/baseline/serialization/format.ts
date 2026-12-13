import { Err, Ok, type BaselineFile, type Result } from '../../../core/index.js';
import type { BaselineError } from '../models/index.js';

export const BASELINE_VERSION = 1;

const INDENT = 2;

export function createEmptyBaseline(): BaselineFile {
  return { version: BASELINE_VERSION, entries: {} };
}

export function serializeBaseline(baseline: BaselineFile): string {
  const sortedFiles = Object.keys(baseline.entries).sort();
  const entries: Record<string, Record<string, number>> = {};

  for (const filePath of sortedFiles) {
    const counts = baseline.entries[filePath];
    if (!counts) continue;

    const ruleCounts = collectPositiveRuleCounts(counts);
    if (Object.keys(ruleCounts).length > 0) {
      entries[filePath] = ruleCounts;
    }
  }

  const payload = { version: BASELINE_VERSION, entries };
  return `${JSON.stringify(payload, null, INDENT)}\n`;
}

export function parseBaseline(
  raw: string,
  filePath: string
): Result<BaselineFile, BaselineError> {
  const parsedResult = parseJsonObject(raw, filePath);
  if (!parsedResult.ok) return parsedResult;

  const versionResult = validateVersion(parsedResult.data, filePath);
  if (!versionResult.ok) return versionResult;

  const entriesResult = validateEntries(parsedResult.data['entries'], filePath);
  if (!entriesResult.ok) return entriesResult;

  return Ok({ version: versionResult.data, entries: entriesResult.data });
}

function collectPositiveRuleCounts(
  counts: Readonly<Record<string, number>>
): Record<string, number> {
  const ruleCounts: Record<string, number> = {};
  for (const ruleName of Object.keys(counts).sort()) {
    const count = counts[ruleName];
    if (count === undefined || count <= 0) continue;
    ruleCounts[ruleName] = count;
  }
  return ruleCounts;
}

function parseJsonObject(
  raw: string,
  filePath: string
): Result<Record<string, unknown>, BaselineError> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error: unknown) {
    return malformedError(
      filePath,
      error instanceof Error ? error.message : String(error)
    );
  }

  if (!isRecord(parsed)) {
    return malformedError(filePath, 'Expected a JSON object at the top level');
  }

  return Ok(parsed);
}

function validateVersion(
  parsed: Record<string, unknown>,
  filePath: string
): Result<number, BaselineError> {
  const version = parsed['version'];
  if (typeof version !== 'number' || !Number.isInteger(version)) {
    return malformedError(filePath, 'Missing or non-integer "version" field');
  }

  if (version !== BASELINE_VERSION) {
    return Err({
      kind: 'BaselineVersionUnsupported',
      path: filePath,
      found: version,
      supported: BASELINE_VERSION,
    });
  }

  return Ok(version);
}

function validateEntries(
  rawEntries: unknown,
  filePath: string
): Result<Record<string, Record<string, number>>, BaselineError> {
  if (!isRecord(rawEntries)) {
    return malformedError(filePath, 'Missing or non-object "entries" field');
  }

  const validated: Record<string, Record<string, number>> = {};
  for (const fileKey of Object.keys(rawEntries)) {
    const countsResult = validateRuleCounts(fileKey, rawEntries[fileKey], filePath);
    if (!countsResult.ok) return countsResult;
    if (Object.keys(countsResult.data).length > 0) {
      validated[fileKey] = countsResult.data;
    }
  }

  return Ok(validated);
}

function validateRuleCounts(
  fileKey: string,
  rawCounts: unknown,
  filePath: string
): Result<Record<string, number>, BaselineError> {
  if (!isRecord(rawCounts)) {
    return malformedError(
      filePath,
      `Entry "${fileKey}" is not an object of rule counts`
    );
  }

  const ruleCounts: Record<string, number> = {};
  for (const ruleName of Object.keys(rawCounts)) {
    const count = rawCounts[ruleName];
    if (typeof count !== 'number' || !Number.isInteger(count) || count < 0) {
      return malformedError(
        filePath,
        `Count for "${fileKey}" / "${ruleName}" must be a non-negative integer`
      );
    }
    if (count > 0) ruleCounts[ruleName] = count;
  }

  return Ok(ruleCounts);
}

function malformedError(
  filePath: string,
  detail: string
): Result<never, BaselineError> {
  return Err({ kind: 'BaselineMalformed', path: filePath, detail });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
