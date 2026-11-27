import { defineLifecycleHookRule } from '../lifecycle-hook-rule.js';

export const noNgDoCheckRule = defineLifecycleHookRule({
  id: 'no-ngdocheck',
  hookName: 'ngDoCheck',
  message:
    'Avoid ngDoCheck; signals already track change detection automatically in a zoneless application.',
  recommendation:
    'Remove ngDoCheck; signals already track changes automatically.',
});
