import type { RuleDefinition } from '../../../core/index.js';
import { noDetectChangesTestingRule } from './no-detectchanges-testing/index.js';
import { noNgZoneTestingRule } from './no-ngzone-testing/index.js';
import { noZoneJsTestingFunctionsRule } from './no-zonejs-testing-functions/index.js';

export { noDetectChangesTestingRule } from './no-detectchanges-testing/index.js';
export { noNgZoneTestingRule } from './no-ngzone-testing/index.js';
export { noZoneJsTestingFunctionsRule } from './no-zonejs-testing-functions/index.js';

export const angularTestingRules: readonly RuleDefinition<unknown, unknown>[] =
  Object.freeze([
    noDetectChangesTestingRule as unknown as RuleDefinition<unknown, unknown>,
    noNgZoneTestingRule as unknown as RuleDefinition<unknown, unknown>,
    noZoneJsTestingFunctionsRule as unknown as RuleDefinition<unknown, unknown>,
  ]);
