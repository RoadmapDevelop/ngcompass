import type { PresetConfig } from '@ngcompass/common';
import { buildPresetFromCatalog } from './preset-builder.js';

export const performancePreset: PresetConfig = buildPresetFromCatalog(
  'performance',
  'Rules that directly impact Angular rendering and change-detection performance'
);
