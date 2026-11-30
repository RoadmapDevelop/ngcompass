import { parseAngularVersion, type ConfigIssue } from '../../../../core/index.js';
import { MESSAGES } from '../messages.js';
import type {
  ConfigBlock,
  ConfigBlockValidation,
  ValidationContext,
} from '../../models/index.js';

const LIMITS = {
  WORKERS_MIN: 1,
  WORKERS_CPU_MULTIPLIER: 2,
  CACHE_TTL_MIN: 0,
} as const;

export function validateConfigBlock(
  block: ConfigBlock,
  context: ValidationContext,
  basePath: (string | number)[] = []
): ConfigBlockValidation {
  const issues: ConfigIssue[] = [
    ...validateMaxWorkers(block, context, basePath),
    ...validateCacheTtl(block, basePath),
    ...validateAngularVersion(block, basePath),
  ];

  return { issues };
}

function validateMaxWorkers(
  block: ConfigBlock,
  context: ValidationContext,
  basePath: (string | number)[]
): ConfigIssue[] {
  if (block.maxWorkers === undefined) return [];

  const workerLimit = context.os.cpus().length * LIMITS.WORKERS_CPU_MULTIPLIER;
  if (block.maxWorkers < LIMITS.WORKERS_MIN) {
    return [
      { ...MESSAGES.WORKERS_BELOW_MINIMUM, path: [...basePath, 'maxWorkers'] },
    ];
  }
  if (block.maxWorkers > workerLimit) {
    return [
      {
        ...MESSAGES.WORKERS_EXCESSIVE(block.maxWorkers, workerLimit),
        path: [...basePath, 'maxWorkers'],
      },
    ];
  }
  return [];
}

function validateCacheTtl(
  block: ConfigBlock,
  basePath: (string | number)[]
): ConfigIssue[] {
  if (!block.cache || typeof block.cache !== 'object') return [];
  const { ttl } = block.cache;
  if (ttl === undefined || ttl >= LIMITS.CACHE_TTL_MIN) return [];

  return [
    { ...MESSAGES.NEGATIVE_CACHE_TTL(ttl), path: [...basePath, 'cache', 'ttl'] },
  ];
}

function validateAngularVersion(
  block: ConfigBlock,
  basePath: (string | number)[]
): ConfigIssue[] {
  if (typeof block.angularVersion !== 'string') return [];
  if (parseAngularVersion(block.angularVersion) !== null) return [];

  return [
    {
      ...MESSAGES.INVALID_ANGULAR_VERSION(block.angularVersion),
      path: [...basePath, 'angularVersion'],
    },
  ];
}
