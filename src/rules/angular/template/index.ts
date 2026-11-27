import type { RuleDefinition } from '../../../core/index.js';
import { templatePreferControlFlowRule } from './template-prefer-control-flow/index.js';
import { templateNoAsyncPipeDuplicationRule } from './template-no-async-pipe-duplication/index.js';
import { templateNoAsyncPipeRule } from './template-no-async-pipe/index.js';

export { templatePreferControlFlowRule } from './template-prefer-control-flow/index.js';
export { templateNoAsyncPipeDuplicationRule } from './template-no-async-pipe-duplication/index.js';
export { templateNoAsyncPipeRule } from './template-no-async-pipe/index.js';

export const angularTemplateRules: readonly RuleDefinition<unknown, unknown>[] =
  Object.freeze([
    templatePreferControlFlowRule as unknown as RuleDefinition<unknown, unknown>,
    templateNoAsyncPipeDuplicationRule as unknown as RuleDefinition<
      unknown,
      unknown
    >,
    templateNoAsyncPipeRule as unknown as RuleDefinition<unknown, unknown>,
  ]);
