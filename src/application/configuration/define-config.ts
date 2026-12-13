import type { AnalyzerConfig } from '../../core/index.js';

export function defineConfig<TConfig extends AnalyzerConfig>(
  config: TConfig
): TConfig {
  return config;
}
