import type {
  AstCache,
  ConfigIssue,
  ConfigValidationResult,
} from '../../../core/index.js';
import type { WritableIssue } from '../models/index.js';
import type { ValidatedConfig } from '../validation/schema.js';
import { enrichIssueLocations } from './enricher.js';

export const VALIDATION_ERROR_CODES = {
  CHECK_FAILED: 'check-failed',
  PROFILE_NOT_FOUND: 'error-profile-not-found',
} as const;

export interface IssueFileLocationSource {
  readonly filePath: string;
  readonly fileContent?: string;
  readonly astCache?: AstCache;
  readonly contentHash?: string;
}

const BUILTIN_PRESETS = new Set([
  'recommended',
  'strict',
  'performance',
  'reactivity',
  'all',
]);

export async function attachIssueFileLocations(
  issues: ConfigIssue[],
  source: IssueFileLocationSource
): Promise<void> {
  if (source.fileContent) {
    await enrichIssueLocations(issues, {
      fileContent: source.fileContent,
      filePath: source.filePath,
      astCache: source.astCache,
      contentHash: source.contentHash,
    });
    return;
  }
  for (const issue of issues as WritableIssue[]) {
    if (!issue.file) issue.file = source.filePath;
  }
}

function deduplicateIssues(issues: ConfigIssue[]): ConfigIssue[] {
  const seen = new Set<string>();
  return issues.filter((issue) => {
    const pathKey = issue.path ? issue.path.join('.') : '';
    const key = `${issue.code}:${issue.message}:${pathKey}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function sortIssuesBySeverity(issues: ConfigIssue[]): ConfigIssue[] {
  return [...issues].sort((a, b) => {
    if (a.severity === b.severity) return 0;
    return a.severity === 'error' ? -1 : 1;
  });
}

function hasErrors(issues: ConfigIssue[]): boolean {
  return issues.some((issue) => issue.severity === 'error');
}

export function buildValidationResult(
  issues: ConfigIssue[],
  finalConfig: ValidatedConfig | undefined
): ConfigValidationResult {
  const unique = sortIssuesBySeverity(deduplicateIssues(issues));
  const valid = !hasErrors(unique);
  return {
    config: valid ? finalConfig : undefined,
    report: { valid, issues: unique },
  };
}

export function resolveConfigProfiles(
  rawConfig: unknown
): Record<string, unknown> {
  if (!rawConfig || typeof rawConfig !== 'object') return {};
  const profiles = (rawConfig as Record<string, unknown>).profiles;
  if (!profiles || typeof profiles !== 'object') return {};
  return profiles as Record<string, unknown>;
}

export function buildProfileNotFoundResult(
  profile: string,
  availableProfiles: Record<string, unknown>,
  filePath: string | undefined
): ConfigValidationResult {
  const available = Object.keys(availableProfiles).join(', ');
  const stripped = profile.replace(/^ngcompass:/, '');
  const looksLikePreset = BUILTIN_PRESETS.has(stripped);
  const presetHint = looksLikePreset
    ? ` "${profile}" is a built-in preset, not a config profile. Use 'extends: "ngcompass:${stripped}"' in your config instead.`
    : '';
  return {
    config: undefined,
    report: {
      valid: false,
      issues: [
        {
          code: VALIDATION_ERROR_CODES.PROFILE_NOT_FOUND,
          message: `Profile "${profile}" not found. Available: [${available}]${presetHint}`,
          path: ['profiles', profile],
          severity: 'error',
          file: filePath,
        },
      ],
    },
  };
}
