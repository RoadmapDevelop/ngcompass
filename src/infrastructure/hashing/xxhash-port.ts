import type { HasherPort } from '../../core/index.js';
import { computeHash, initHasher } from '../cache/hashing.js';

export function createXxHashPort(): HasherPort {
  return {
    init: initHasher,
    computeHash,
  };
}

export const defaultXxHashPort: HasherPort = createXxHashPort();
