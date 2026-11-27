import type { PresetConfig } from '../../core/index.js';
import { buildPresetFromCatalog } from './preset-builder.js';

export const performancePreset: PresetConfig = buildPresetFromCatalog(
  'performance',
  'Rules that directly impact Angular rendering and change-detection performance'
);
