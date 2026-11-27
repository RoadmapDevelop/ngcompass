import type { PresetConfig } from '@ngcompass/common';
import { buildPresetFromCatalog } from './preset-builder.js';

export const securityPreset: PresetConfig = buildPresetFromCatalog(
  'security',
  'XSS and sanitization bypass prevention rules'
);
