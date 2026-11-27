/**
 * @fileoverview Derives PresetConfig rule maps directly from RuleDefinition metadata.
 */
import type {
  BuiltinPreset,
  DiagnosticSeverity,
  PresetConfig,
  RuleConfig,
  RuleDefinition,
} from '../../core/index.js';
import { builtinRules } from '../catalog.js';

function toPresetRuleSeverity(severity: DiagnosticSeverity): RuleConfig {
  return severity === 'error' ? 'error' : 'warn';
}

export function buildPresetFromCatalog(
  presetId: BuiltinPreset,
  description: string,
  catalog: readonly RuleDefinition<unknown, unknown>[] = builtinRules
): PresetConfig {
  const rules: Record<string, RuleConfig> = {};

  for (const rule of catalog) {
    const inPreset =
      presetId === 'all' || (rule.meta.presets?.includes(presetId) ?? false);
    if (!inPreset) continue;

    const severity =
      rule.meta.presetSeverities?.[presetId] ?? rule.meta.defaultSeverity;
    rules[rule.id] = toPresetRuleSeverity(severity);
  }

  return {
    name: `ngcompass:${presetId}`,
    description,
    rules,
  };
}
