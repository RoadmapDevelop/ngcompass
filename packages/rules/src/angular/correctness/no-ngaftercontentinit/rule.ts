import { defineLifecycleHookRule } from '../lifecycle-hook-rule.js';

export const noNgAfterContentInitRule = defineLifecycleHookRule({
  id: 'no-ngaftercontentinit',
  hookName: 'ngAfterContentInit',
  message:
    'Avoid ngAfterContentInit; use signals and computed() for projected content state instead.',
  recommendation:
    'Remove ngAfterContentInit; derive content state with contentChild()/computed().',
});
