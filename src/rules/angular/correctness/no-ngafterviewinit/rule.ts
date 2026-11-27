import { defineLifecycleHookRule } from '../lifecycle-hook-rule.js';

export const noNgAfterViewInitRule = defineLifecycleHookRule({
  id: 'no-ngafterviewinit',
  hookName: 'ngAfterViewInit',
  message:
    'Avoid ngAfterViewInit; use afterNextRender() for one-shot DOM access or signals for derived view state.',
  recommendation:
    'Remove ngAfterViewInit; use afterNextRender() for DOM access or computed() for derived view state.',
});
