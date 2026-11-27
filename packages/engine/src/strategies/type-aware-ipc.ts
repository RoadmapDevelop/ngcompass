import type { RuleResult } from '@ngcompass/common';

const TYPE_AWARE_FIRST_FILE_TIMEOUT_MS = 30 * 1000;
const TYPE_AWARE_MAX_FILE_TIMEOUT_MS = 30 * 1000;
const TYPE_AWARE_MIN_FILE_TIMEOUT_MS = 1000;
const TYPE_AWARE_FILE_TIMEOUT_MULTIPLIER = 8;

const HEAP_FLAG_PREFIXES = [
  '--max-old-space-size',
  '--max-semi-space-size',
] as const;
const OLD_SPACE_FLAG = '--max-old-space-size';
const DEFAULT_CHILD_MAX_OLD_SPACE_MB = 4096;

export type TypeAwareChildFailureReason =
  | 'timeout'
  | 'crash'
  | 'spawn'
  | 'reported'
  | 'aborted';

export class TypeAwareChildFailure extends Error {
  readonly reason: TypeAwareChildFailureReason;
  readonly partialResults: ReadonlyArray<RuleResult>;
  readonly completedFiles: ReadonlySet<string>;

  constructor(
    message: string,
    reason: TypeAwareChildFailureReason,
    partialResults: ReadonlyArray<RuleResult>,
    completedFiles: ReadonlySet<string>
  ) {
    super(message);
    this.name = 'TypeAwareChildFailure';
    this.reason = reason;
    this.partialResults = partialResults;
    this.completedFiles = completedFiles;
  }
}

const normalizeFlag = (flag: string): string => flag.split('_').join('-');

const setsOldSpaceLimit = (value: string | undefined): boolean =>
  value !== undefined && normalizeFlag(value).includes(OLD_SPACE_FLAG);

export function resolveChildExecArgv(
  execArgv: ReadonlyArray<string>,
  nodeOptions: string | undefined
): string[] {
  const forwarded: string[] = [];
  let hasOldSpaceLimit = setsOldSpaceLimit(nodeOptions);

  for (let i = 0; i < execArgv.length; i++) {
    const arg = execArgv[i];
    if (arg === '--expose-gc') continue;
    const normalized = normalizeFlag(arg);
    const matchedPrefix = HEAP_FLAG_PREFIXES.find(
      (prefix) => normalized === prefix || normalized.startsWith(`${prefix}=`)
    );
    if (!matchedPrefix) continue;
    forwarded.push(arg);
    if (
      normalized === OLD_SPACE_FLAG ||
      normalized.startsWith(`${OLD_SPACE_FLAG}=`)
    ) {
      hasOldSpaceLimit = true;
    }
    if (normalized === matchedPrefix && i + 1 < execArgv.length) {
      forwarded.push(execArgv[++i]);
    }
  }

  const argv = ['--expose-gc', ...forwarded];
  if (!hasOldSpaceLimit) {
    argv.push(`${OLD_SPACE_FLAG}=${DEFAULT_CHILD_MAX_OLD_SPACE_MB}`);
  }
  return argv;
}

export function computeAdaptiveFileBudget(
  explicitMs: number | undefined,
  observedFiles: number,
  maxObservedMs: number
): number {
  if (explicitMs !== undefined) return explicitMs;
  if (observedFiles === 0) return TYPE_AWARE_FIRST_FILE_TIMEOUT_MS;
  const adaptive = maxObservedMs * TYPE_AWARE_FILE_TIMEOUT_MULTIPLIER;
  return Math.min(
    TYPE_AWARE_MAX_FILE_TIMEOUT_MS,
    Math.max(TYPE_AWARE_MIN_FILE_TIMEOUT_MS, adaptive)
  );
}

export const hasIpcKind = (message: unknown, kind: string): boolean =>
  !!message &&
  typeof message === 'object' &&
  (message as { kind?: unknown }).kind === kind;

export const isTypeAwareFileStart = (
  message: unknown
): message is { kind: 'file-start'; filePath: string } =>
  hasIpcKind(message, 'file-start') &&
  typeof (message as { filePath?: unknown }).filePath === 'string';

export const isTypeAwareFileResult = (
  message: unknown
): message is { kind: 'file-result'; filePath: string; results: RuleResult[] } =>
  hasIpcKind(message, 'file-result') &&
  typeof (message as { filePath?: unknown }).filePath === 'string' &&
  Array.isArray((message as { results?: unknown }).results);

export const isTypeAwareChildError = (
  message: unknown
): message is { kind: 'error'; error: string } =>
  hasIpcKind(message, 'error') &&
  typeof (message as { error?: unknown }).error === 'string';
