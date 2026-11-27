import type { RuleResult } from '../../core/index.js';

export {
  computeAdaptiveFileBudget,
  resolveChildExecArgv,
} from '../policies/index.js';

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
