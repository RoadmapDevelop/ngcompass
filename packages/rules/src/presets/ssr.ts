import type { PresetConfig } from '@ngcompass/common';
import { buildPresetFromCatalog } from './preset-builder.js';

export const ssrPreset: PresetConfig = buildPresetFromCatalog(
  'ssr',
  'Platform safety rules for Angular SSR / Universal applications'
);
