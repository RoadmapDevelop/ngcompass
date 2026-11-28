import type {
  ConfigValidationResult,
  AsyncDriver,
  ConfigCache,
} from '../../../core/index.js';

export const createConfigCache = (
  driver: AsyncDriver<ConfigValidationResult>
): ConfigCache => ({
  get: (hash) => driver.get(hash),
  set: (hash, report) => driver.set(hash, report),
});
