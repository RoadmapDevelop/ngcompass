import type { PluginManifest, RuleMetadata } from '../../core/index.js';

export interface RulePlugin {
  readonly name: string;

  readonly handler: unknown;

  readonly meta?: Partial<RuleMetadata>;

  readonly manifest?: PluginManifest;
}

export interface RegisterOptions {
  allowOverride?: boolean;
}
