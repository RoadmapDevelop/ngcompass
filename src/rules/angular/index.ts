import type { RuleDefinition } from '../../core/index.js';
import { angularCorrectnessRules } from './correctness/index.js';
import { angularPerformanceRules } from './performance/index.js';
import { angularSecurityRules } from './security/index.js';
import { angularSsrRules } from './ssr/index.js';
import { angularReactivityRules } from './reactivity/index.js';
import { angularModernizationRules } from './modernization/index.js';
import { angularTemplateRules } from './template/index.js';
import { angularTestingRules } from './testing/index.js';

export * from './correctness/index.js';
export * from './performance/index.js';
export * from './security/index.js';
export * from './ssr/index.js';
export * from './reactivity/index.js';
export * from './modernization/index.js';
export * from './template/index.js';
export * from './testing/index.js';

export const angularRules: readonly RuleDefinition<unknown, unknown>[] =
  Object.freeze([
    ...angularCorrectnessRules,
    ...angularPerformanceRules,
    ...angularSecurityRules,
    ...angularSsrRules,
    ...angularReactivityRules,
    ...angularModernizationRules,
    ...angularTemplateRules,
    ...angularTestingRules,
  ]);
