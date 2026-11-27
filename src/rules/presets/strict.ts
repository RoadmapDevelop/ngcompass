import type { PresetConfig } from '../../core/index.js';
import { buildPresetFromCatalog } from './preset-builder.js';

export const strictPreset: PresetConfig = buildPresetFromCatalog(
  'strict',
  'High-confidence rules at error severity'
);
