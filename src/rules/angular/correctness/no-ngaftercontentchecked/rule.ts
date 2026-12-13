import { defineLifecycleHookRule } from '../lifecycle-hook-rule.js';

export const noNgAfterContentCheckedRule = defineLifecycleHookRule({
  id: 'no-ngaftercontentchecked',
  hookName: 'ngAfterContentChecked',
  message:
    'Avoid ngAfterContentChecked; use signals and computed() for projected content state instead.',
  recommendation:
    'Remove ngAfterContentChecked; derive content state with contentChild()/computed().',
});
