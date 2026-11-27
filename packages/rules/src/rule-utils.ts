/**
 * @fileoverview Temporary compatibility barrel re-exporting decomposed domain
 * inspection modules during Epic 6 (ARC-26). Retired in ARC-29 once all rules
 * import directly from ./inspection/*.
 */
export * from './inspection/index.js';
