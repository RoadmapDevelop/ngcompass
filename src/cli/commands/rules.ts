import { Command } from 'commander';
import { getRulesReporter } from '../../reporters/index.js';
import {
  createBuiltinRuleRegistry,
  isBuiltinPreset,
  type RuleRegistry,
  exitWithError,
  printError,
} from '../../application/index.js';
import pc from 'picocolors';

function validatePresetOption(preset: string | undefined): void {
  if (!preset || isBuiltinPreset(preset)) return;

  printError(`Unknown preset: "${preset}".`);
  process.stderr.write(
    pc.dim(
      'Available presets: recommended, strict, all, performance, reactivity\n'
    )
  );
  exitWithError();
}

function executeRulesCommand(
  ruleName: string | undefined,
  opts: { preset?: string },
  registry?: RuleRegistry
): void {
  validatePresetOption(opts.preset);

  const activeRegistry =
    registry && registry.size > 0 ? registry : createBuiltinRuleRegistry();
  const entries = activeRegistry.getListEntries();
  const reporter = getRulesReporter({ preset: opts.preset });

  if (!ruleName) {
    reporter.render(entries);
    return;
  }

  const rule = entries.find((entry) => entry.name === ruleName);
  if (!rule) {
    printError(`Rule "${ruleName}" not found.`);
    process.stderr.write(
      pc.dim('Run `ngcompass rules` to list available rules.\n')
    );
    exitWithError();
    return;
  }
  reporter.renderSingleRule(rule);
}

export function registerRulesCommand(
  program: Command,
  registry?: RuleRegistry
): void {
  program
    .command('rules [ruleName]')
    .description(
      'Browse available rules or inspect details for a specific rule'
    )
    .option(
      '--preset <name>',
      'Filter by preset: recommended, strict, performance, reactivity, or all'
    )
    .action((ruleName: string | undefined, opts: { preset?: string }) => {
      executeRulesCommand(ruleName, opts, registry);
    });
}
