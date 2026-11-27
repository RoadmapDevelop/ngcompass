import type { PluginManifest, RuleMetadata } from '@ngcompass/common';

export interface RulePlugin {
  readonly name: string;

  readonly handler: unknown;

  readonly meta?: Partial<RuleMetadata>;

  readonly manifest?: PluginManifest;
}

export interface RegisterOptions {
  allowOverride?: boolean;
}
