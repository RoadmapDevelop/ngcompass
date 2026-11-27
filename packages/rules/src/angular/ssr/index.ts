import type { RuleDefinition } from '@ngcompass/common';
import { noDocumentAccessRule } from './no-document-access/index.js';
import { preferAfterRenderOverAfterViewInitRule } from './prefer-after-render-over-after-view-init/index.js';

export { noDocumentAccessRule } from './no-document-access/index.js';
export { preferAfterRenderOverAfterViewInitRule } from './prefer-after-render-over-after-view-init/index.js';

export const angularSsrRules: readonly RuleDefinition<unknown, unknown>[] =
  Object.freeze([
    noDocumentAccessRule as unknown as RuleDefinition<unknown, unknown>,
    preferAfterRenderOverAfterViewInitRule as unknown as RuleDefinition<
      unknown,
      unknown
    >,
  ]);
