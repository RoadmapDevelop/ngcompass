/**
 * @fileoverview Unified root ngcompass package public entry point (".").
 */
export { run } from './cli/index.js';
export {
  createNgCompass,
  defineConfig,
  type CreateNgCompassOptions,
  type NgCompassApplication,
  type NgCompassWorkerPaths,
  type ReporterFactory,
} from './application/index.js';
export * from '@ngcompass/common';
