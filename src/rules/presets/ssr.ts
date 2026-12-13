import type { PresetConfig } from '../../core/index.js';
import { buildPresetFromCatalog } from './preset-builder.js';

export const ssrPreset: PresetConfig = buildPresetFromCatalog(
  'ssr',
  'Platform safety rules for Angular SSR / Universal applications'
);
