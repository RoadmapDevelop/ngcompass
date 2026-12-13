import { defineLifecycleHookRule } from '../lifecycle-hook-rule.js';

export const noNgOnChangesRule = defineLifecycleHookRule({
  id: 'no-ngonchanges',
  hookName: 'ngOnChanges',
  message:
    'Avoid ngOnChanges; derive state from input() signals with computed() instead in a zoneless application.',
  recommendation:
    'Remove ngOnChanges; derive state from input() signals with computed().',
});
