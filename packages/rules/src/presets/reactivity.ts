import type { PresetConfig } from '@ngcompass/common';
import { buildPresetFromCatalog } from './preset-builder.js';

export const reactivityPreset: PresetConfig = buildPresetFromCatalog(
  'reactivity',
  'Signals correctness and RxJS → Signals migration rules for Angular 17+ projects'
);
