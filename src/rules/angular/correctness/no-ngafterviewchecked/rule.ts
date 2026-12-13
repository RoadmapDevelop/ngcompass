import { defineLifecycleHookRule } from '../lifecycle-hook-rule.js';

export const noNgAfterViewCheckedRule = defineLifecycleHookRule({
  id: 'no-ngafterviewchecked',
  hookName: 'ngAfterViewChecked',
  message:
    'Avoid ngAfterViewChecked; use signals and computed() for derived view state instead.',
  recommendation:
    'Remove ngAfterViewChecked; derive view state with viewChild()/computed().',
});
