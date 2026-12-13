import type { PresetConfig } from '../../core/index.js';
import { buildPresetFromCatalog } from './preset-builder.js';

export const allPreset: PresetConfig = buildPresetFromCatalog(
  'all',
  'All available rules enabled at their default severity'
);
