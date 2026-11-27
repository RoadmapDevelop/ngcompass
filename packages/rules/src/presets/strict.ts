import type { PresetConfig } from '@ngcompass/common';
import { buildPresetFromCatalog } from './preset-builder.js';

export const strictPreset: PresetConfig = buildPresetFromCatalog(
  'strict',
  'High-confidence rules at error severity'
);
