import type { RuleDefinition } from '../../../core/index.js';
import { rxjsNoSubscribeInComponentRule } from './rxjs-no-subscribe-in-component/index.js';
import { rxjsRequireTakeUntilDestroyedRule } from './rxjs-require-take-until-destroyed/index.js';
import { rxjsAvoidSubjectRule } from './rxjs-avoid-subject-as-event-bus/index.js';
import { rxjsPreferToSignalRule } from './rxjs-prefer-to-signal-for-template-state/index.js';
import { toSignalRequireInitialValueRule } from './to-signal-require-initial-value/index.js';
import { signalPreferComputedRule } from './signal-prefer-computed-over-sync-effect/index.js';
import { signalAvoidUntrackedRule } from './signal-avoid-untracked-overuse/index.js';

export {
  rxjsNoSubscribeInComponentRule,
  rxjsRequireTakeUntilDestroyedRule,
  rxjsAvoidSubjectRule,
  rxjsPreferToSignalRule,
  toSignalRequireInitialValueRule,
  signalPreferComputedRule,
  signalAvoidUntrackedRule,
};

export const angularReactivityRules: readonly RuleDefinition<
  unknown,
  unknown
>[] = Object.freeze([
  rxjsNoSubscribeInComponentRule as unknown as RuleDefinition<unknown, unknown>,
  rxjsRequireTakeUntilDestroyedRule as unknown as RuleDefinition<
    unknown,
    unknown
  >,
  rxjsAvoidSubjectRule as unknown as RuleDefinition<unknown, unknown>,
  rxjsPreferToSignalRule as unknown as RuleDefinition<unknown, unknown>,
  toSignalRequireInitialValueRule as unknown as RuleDefinition<
    unknown,
    unknown
  >,
  signalPreferComputedRule as unknown as RuleDefinition<unknown, unknown>,
  signalAvoidUntrackedRule as unknown as RuleDefinition<unknown, unknown>,
]);
