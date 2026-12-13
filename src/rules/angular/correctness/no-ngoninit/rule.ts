import { defineLifecycleHookRule } from '../lifecycle-hook-rule.js';

export const noNgOnInitRule = defineLifecycleHookRule({
  id: 'no-ngoninit',
  hookName: 'ngOnInit',
  message:
    'Avoid ngOnInit; resources and signals are reactive, so manual init phases are not needed in a zoneless application.',
  recommendation:
    'Remove ngOnInit; initialize state in field initializers or with rxResource()/computed().',
});
