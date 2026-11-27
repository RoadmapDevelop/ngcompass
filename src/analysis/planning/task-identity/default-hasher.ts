import crypto from 'node:crypto';
import type { HasherPort } from '../../../core/index.js';

export const createSha256Hasher = (): HasherPort => ({
  init: async (): Promise<void> => {},
  computeHash: (content: string | Uint8Array): string => {
    const hasher = crypto.createHash('sha256');
    hasher.update(content);
    return hasher.digest('hex');
  },
});

export const fallbackHasher: HasherPort = createSha256Hasher();

export const initDefaultHasher = async (hasher?: HasherPort): Promise<void> => {
  await (hasher ?? fallbackHasher).init();
};

export const computeDefaultHash = (
  content: string | Uint8Array,
  hasher?: HasherPort
): string => (hasher ?? fallbackHasher).computeHash(content);
