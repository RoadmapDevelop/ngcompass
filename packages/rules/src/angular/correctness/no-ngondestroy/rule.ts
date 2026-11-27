import { defineLifecycleHookRule } from '../lifecycle-hook-rule.js';

export const noNgOnDestroyRule = defineLifecycleHookRule({
  id: 'no-ngondestroy',
  hookName: 'ngOnDestroy',
  message:
    'Avoid ngOnDestroy; signals and resources auto-destroy. Use DestroyRef.onDestroy() for the rare manual cleanup.',
  recommendation:
    'Remove ngOnDestroy; use takeUntilDestroyed() or DestroyRef.onDestroy() for the rare manual cleanup.',
});
