/**
 * @fileoverview Public programmatic Node API entry point ("./node").
 */
export {
  createNgCompass,
  type CreateNgCompassOptions,
  type NgCompassApplication,
  type NgCompassWorkerPaths,
  type ReporterFactory,
} from './composition/create-ngcompass.js';
export { defineConfig } from './configuration/index.js';
