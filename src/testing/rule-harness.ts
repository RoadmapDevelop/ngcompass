/**
 * @fileoverview Deterministic in-memory rule test harness ("./testing").
 */
import type {
  ArtifactProvider,
  CapabilityToken,
  Diagnostic,
  RuleDefinition,
} from '@ngcompass/common';
import { runKernelAnalysis } from '../analysis/index.js';
import { createFakeFrameworkAdapter } from './fake-framework.js';
import { createVirtualWorkspace } from './memory-ports.js';

export interface RunRuleHarnessOptions {
  readonly rule: RuleDefinition<unknown, unknown>;
  readonly files: Readonly<Record<string, string>>;
  readonly fileFilter?: (relativePath: string) => boolean;
  readonly capabilities?: readonly CapabilityToken<unknown>[];
  readonly providers?: readonly ArtifactProvider<unknown>[];
}

export interface RunRuleHarnessResult {
  readonly diagnostics: readonly Diagnostic[];
  readonly totalFiles: number;
  readonly totalErrors: number;
  readonly totalWarnings: number;
}

export async function runRuleInMemory(
  options: RunRuleHarnessOptions
): Promise<RunRuleHarnessResult> {
  const workspace = createVirtualWorkspace(options.files);
  const adapter = createFakeFrameworkAdapter({
    capabilities: options.capabilities,
    createArtifactProviders: () => options.providers ?? [],
  });

  const output = await runKernelAnalysis({
    workspace,
    adapter,
    rules: [options.rule],
    fileFilter: options.fileFilter,
  });

  return {
    diagnostics: output.result.diagnostics,
    totalFiles: output.result.stats.totalFiles,
    totalErrors: output.result.stats.totalErrors,
    totalWarnings: output.result.stats.totalWarnings,
  };
}
