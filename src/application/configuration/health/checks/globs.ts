import { minimatch } from 'minimatch';
import type { ConfigIssue } from '../../../../core/index.js';
import { MESSAGES } from '../messages.js';
import type { ConfigBlockValidation } from '../../models/index.js';
import type { ValidatedConfig } from '../../validation/schema.js';

const TRIPLE_SLASH_RE = /\/\/\//;
const BRACE_OPEN_RE = /\{/g;
const BRACE_CLOSE_RE = /\}/g;
const BRACKET_OPEN_RE = /\[/g;
const BRACKET_CLOSE_RE = /\]/g;
const SAMPLE_FILE = 'sample.ts';

function countMatches(pattern: string, regex: RegExp): number {
  return (pattern.match(regex) ?? []).length;
}

function checkBlockingGlobError(
  field: string,
  pattern: string,
  path: (string | number)[]
): ConfigIssue | null {
  if (!pattern || pattern.trim() === '') {
    return { ...MESSAGES.EMPTY_GLOB_PATTERN(field), path };
  }

  if (countMatches(pattern, BRACKET_OPEN_RE) !== countMatches(pattern, BRACKET_CLOSE_RE)) {
    return {
      ...MESSAGES.INVALID_GLOB_PATTERN(pattern, 'unmatched character class brackets'),
      path,
    };
  }

  if (TRIPLE_SLASH_RE.test(pattern) || pattern.startsWith('///')) {
    return {
      ...MESSAGES.INVALID_GLOB_PATTERN(pattern, 'invalid path pattern with multiple slashes'),
      path,
    };
  }

  return null;
}

function validateSingleGlob(
  field: string,
  pattern: string,
  path: (string | number)[]
): ConfigIssue[] {
  const blocking = checkBlockingGlobError(field, pattern, path);
  if (blocking) return [blocking];

  const issues: ConfigIssue[] = [];
  if (pattern.endsWith('\\') || pattern.endsWith('/')) {
    issues.push({
      ...MESSAGES.INVALID_GLOB_PATTERN(pattern, 'trailing slash not allowed'),
      path,
    });
  }

  if (countMatches(pattern, BRACE_OPEN_RE) !== countMatches(pattern, BRACE_CLOSE_RE)) {
    issues.push({
      ...MESSAGES.INVALID_GLOB_PATTERN(pattern, 'unmatched braces'),
      path,
    });
  }

  const minimatchIssue = checkMinimatchSyntax(pattern, path);
  if (minimatchIssue) issues.push(minimatchIssue);
  return issues;
}

function checkMinimatchSyntax(
  pattern: string,
  path: (string | number)[]
): ConfigIssue | null {
  try {
    minimatch(SAMPLE_FILE, pattern);
    return null;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ...MESSAGES.INVALID_GLOB_PATTERN(pattern, message), path };
  }
}

function findDuplicates(patterns: readonly string[]): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const pattern of patterns) {
    if (seen.has(pattern)) {
      duplicates.add(pattern);
    } else {
      seen.add(pattern);
    }
  }
  return [...duplicates];
}

export function validateGlobPatterns(
  config: ValidatedConfig,
  basePath: (string | number)[] = []
): ConfigBlockValidation {
  const issues: ConfigIssue[] = [];
  const targetFields = ['include', 'exclude', 'ignorePatterns'] as const;

  for (const field of targetFields) {
    const patterns = config[field];
    if (!Array.isArray(patterns)) continue;

    for (let i = 0; i < patterns.length; i++) {
      issues.push(...validateSingleGlob(field, patterns[i], [...basePath, field, i]));
    }

    const duplicates = findDuplicates(patterns);
    if (duplicates.length > 0) {
      issues.push({
        ...MESSAGES.DUPLICATE_PATTERNS(field, duplicates),
        path: [...basePath, field],
      });
    }
  }

  if (!config.include || config.include.length === 0) {
    issues.push({ ...MESSAGES.EMPTY_INCLUDE, path: [...basePath, 'include'] });
  }

  if (!config.exclude || config.exclude.length === 0) {
    issues.push({ ...MESSAGES.EMPTY_EXCLUDE, path: [...basePath, 'exclude'] });
  }

  return { issues };
}
