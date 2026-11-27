/**
 * @fileoverview Application use cases, configuration, baseline & composition root entry point.
 */
export * from '@ngcompass/baseline';
export * from '@ngcompass/config';
export {
  createNgCompass,
  type CreateNgCompassOptions,
  type NgCompassApplication,
  type NgCompassWorkerPaths,
  type ReporterFactory,
} from './node-api.js';
