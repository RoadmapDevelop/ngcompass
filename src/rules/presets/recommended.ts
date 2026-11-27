import type { PresetConfig } from '../../core/index.js';
import { buildPresetFromCatalog } from './preset-builder.js';

export const recommendedPreset: PresetConfig = buildPresetFromCatalog(
  'recommended',
  'High-confidence rules that prevent real bugs and regressions in any Angular project'
);
