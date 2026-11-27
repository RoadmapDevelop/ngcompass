import type { PresetConfig } from '../../core/index.js';
import { buildPresetFromCatalog } from './preset-builder.js';

export const securityPreset: PresetConfig = buildPresetFromCatalog(
  'security',
  'XSS and sanitization bypass prevention rules'
);
