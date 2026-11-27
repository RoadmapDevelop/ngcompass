import type { RuleDefinition } from '../../../core/index.js';
import { signalNoSideEffectsInComputedRule } from './signal-no-side-effects-in-computed/index.js';
import { signalEffectDestroyScopedRule } from './signal-effect-must-be-destroy-scoped/index.js';
import { noNgZoneRule } from './no-ngzone/index.js';
import { componentNoManualDetectChangesRule } from './component-no-manual-detect-changes/index.js';
import { noChangeDetectorRefRule } from './no-changedetectorref/index.js';
import { noDirectiveAccessorRule } from './no-directive-accessor/index.js';
import { noProvideZoneChangeDetectionRule } from './no-providezonechangedetection/index.js';
import { noReactiveFormsRule } from './no-reactive-forms/index.js';
import { noZoneJsImportRule } from './no-zonejs-import/index.js';
import { noNgOnInitRule } from './no-ngoninit/index.js';
import { noNgOnChangesRule } from './no-ngonchanges/index.js';
import { noNgDoCheckRule } from './no-ngdocheck/index.js';
import { noNgAfterContentInitRule } from './no-ngaftercontentinit/index.js';
import { noNgAfterContentCheckedRule } from './no-ngaftercontentchecked/index.js';
import { noNgAfterViewInitRule } from './no-ngafterviewinit/index.js';
import { noNgAfterViewCheckedRule } from './no-ngafterviewchecked/index.js';
import { noNgOnDestroyRule } from './no-ngondestroy/index.js';

export { signalNoSideEffectsInComputedRule } from './signal-no-side-effects-in-computed/index.js';
export { signalEffectDestroyScopedRule } from './signal-effect-must-be-destroy-scoped/index.js';
export { noNgZoneRule } from './no-ngzone/index.js';
export { componentNoManualDetectChangesRule } from './component-no-manual-detect-changes/index.js';
export { noChangeDetectorRefRule } from './no-changedetectorref/index.js';
export { noDirectiveAccessorRule } from './no-directive-accessor/index.js';
export { noDirectiveWritablePropertyRule } from './no-directive-writable-property/index.js';
export { noProvideZoneChangeDetectionRule } from './no-providezonechangedetection/index.js';
export { noReactiveFormsRule } from './no-reactive-forms/index.js';
export { noZoneJsImportRule } from './no-zonejs-import/index.js';
export { noNgOnInitRule } from './no-ngoninit/index.js';
export { noNgOnChangesRule } from './no-ngonchanges/index.js';
export { noNgDoCheckRule } from './no-ngdocheck/index.js';
export { noNgAfterContentInitRule } from './no-ngaftercontentinit/index.js';
export { noNgAfterContentCheckedRule } from './no-ngaftercontentchecked/index.js';
export { noNgAfterViewInitRule } from './no-ngafterviewinit/index.js';
export { noNgAfterViewCheckedRule } from './no-ngafterviewchecked/index.js';
export { noNgOnDestroyRule } from './no-ngondestroy/index.js';

export const angularCorrectnessRules: readonly RuleDefinition<
  unknown,
  unknown
>[] = Object.freeze([
  signalNoSideEffectsInComputedRule as unknown as RuleDefinition<unknown, unknown>,
  signalEffectDestroyScopedRule as unknown as RuleDefinition<unknown, unknown>,
  noNgZoneRule as unknown as RuleDefinition<unknown, unknown>,
  componentNoManualDetectChangesRule as unknown as RuleDefinition<unknown, unknown>,
  noChangeDetectorRefRule as unknown as RuleDefinition<unknown, unknown>,
  noDirectiveAccessorRule as unknown as RuleDefinition<unknown, unknown>,
  noProvideZoneChangeDetectionRule as unknown as RuleDefinition<unknown, unknown>,
  noReactiveFormsRule as unknown as RuleDefinition<unknown, unknown>,
  noZoneJsImportRule as unknown as RuleDefinition<unknown, unknown>,
  noNgOnInitRule as unknown as RuleDefinition<unknown, unknown>,
  noNgOnChangesRule as unknown as RuleDefinition<unknown, unknown>,
  noNgDoCheckRule as unknown as RuleDefinition<unknown, unknown>,
  noNgAfterContentInitRule as unknown as RuleDefinition<unknown, unknown>,
  noNgAfterContentCheckedRule as unknown as RuleDefinition<unknown, unknown>,
  noNgAfterViewInitRule as unknown as RuleDefinition<unknown, unknown>,
  noNgAfterViewCheckedRule as unknown as RuleDefinition<unknown, unknown>,
  noNgOnDestroyRule as unknown as RuleDefinition<unknown, unknown>,
]);
