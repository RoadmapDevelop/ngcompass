import type { PresetConfig } from '@ngcompass/common';
import { buildPresetFromCatalog } from './preset-builder.js';

export const zonelessPreset: PresetConfig = buildPresetFromCatalog(
  'zoneless',
  'Rules to enforce zoneless best practices, signals, and no-ngzone in Angular applications'
);
