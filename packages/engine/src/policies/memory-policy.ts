import v8 from 'node:v8';

import {
  getHeapPressureRatio,
  requestGarbageCollection,
} from '../analysis/runtime-memory.js';

export const DEFAULT_PARENT_GC_PRESSURE_RATIO = 0.8;
const PREFLIGHT_ADVISORY_HEAP_GB = 4;
const PREFLIGHT_ADVISORY_FILE_COUNT = 600;
const HEAP_FLAG_PREFIXES = [
  '--max-old-space-size',
  '--max-semi-space-size',
] as const;
const OLD_SPACE_FLAG = '--max-old-space-size';
const DEFAULT_CHILD_MAX_OLD_SPACE_MB = 4096;

export interface MemoryPolicyOptions {
  readonly pressureRatio?: number;
  readonly getPressureRatio?: () => number;
  readonly requestGc?: () => boolean;
  readonly getHeapLimitBytes?: () => number;
}

export interface MemoryPolicy {
  readonly pressureRatio: number;
  checkPressureAndCollect(): boolean;
  evaluatePreflightAdvisory(typeAwareFileCount: number): string | undefined;
  resolveChildExecArgv(
    execArgv?: ReadonlyArray<string>,
    nodeOptions?: string
  ): string[];
}

const normalizeFlag = (flag: string): string => flag.split('_').join('-');

const setsOldSpaceLimit = (value: string | undefined): boolean =>
  value !== undefined && normalizeFlag(value).includes(OLD_SPACE_FLAG);

/**
 * Resolves Node execArgv for forked type-aware child processes, ensuring
 * `--expose-gc` is present and preserving any user-supplied heap flags.
 */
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

export function evaluatePreflightHeapAdvisory(
  typeAwareFileCount: number,
  heapLimitBytes = v8.getHeapStatistics().heap_size_limit
): string | undefined {
  const heapLimitGb = heapLimitBytes / 1024 ** 3;
  if (heapLimitGb >= PREFLIGHT_ADVISORY_HEAP_GB) return undefined;
  if (typeAwareFileCount < PREFLIGHT_ADVISORY_FILE_COUNT) return undefined;
  const heap = heapLimitGb.toFixed(1);
  const count = typeAwareFileCount.toLocaleString();
  return (
    `Large type-aware workload: ${count} files on a ${heap} GB heap built into a single TypeScript program. ` +
    `If analysis runs out of memory, raise it with NODE_OPTIONS=--max-old-space-size=8192 or run with --skip-type-check.`
  );
}

export function createMemoryPolicy(
  options: MemoryPolicyOptions = {}
): MemoryPolicy {
  const pressureRatio =
    options.pressureRatio ?? DEFAULT_PARENT_GC_PRESSURE_RATIO;
  const readPressure = options.getPressureRatio ?? getHeapPressureRatio;
  const triggerGc = options.requestGc ?? requestGarbageCollection;
  const readHeapLimit =
    options.getHeapLimitBytes ?? (() => v8.getHeapStatistics().heap_size_limit);

  return {
    pressureRatio,
    checkPressureAndCollect(): boolean {
      if (readPressure() < pressureRatio) return false;
      return triggerGc();
    },
    evaluatePreflightAdvisory(typeAwareFileCount: number): string | undefined {
      return evaluatePreflightHeapAdvisory(typeAwareFileCount, readHeapLimit());
    },
    resolveChildExecArgv(
      execArgv: ReadonlyArray<string> = process.execArgv,
      nodeOptions: string | undefined = process.env.NODE_OPTIONS
    ): string[] {
      return resolveChildExecArgv(execArgv, nodeOptions);
    },
  };
}
