import type { PresetConfig } from '../../core/index.js';
import { buildPresetFromCatalog } from './preset-builder.js';

export const zonelessPreset: PresetConfig = buildPresetFromCatalog(
  'zoneless',
  'Rules to enforce zoneless best practices, signals, and no-ngzone in Angular applications'
);
