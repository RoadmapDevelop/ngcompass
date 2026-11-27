import { Command } from 'commander';
import { getRulesReporter } from '../../reporters/index.js';
import {
  createBuiltinRuleRegistry,
  isBuiltinPreset,
  type RuleRegistry,
} from '../../application/index.js';
import pc from 'picocolors';
import { exitWithError, printError } from '../../application/index.js';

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
      if (opts.preset && !isBuiltinPreset(opts.preset)) {
        printError(`Unknown preset: "${opts.preset}".`);
        process.stderr.write(
          pc.dim(
            'Available presets: recommended, strict, all, performance, reactivity\n'
          )
        );
        exitWithError();
      }

      const activeRegistry =
        registry && registry.size > 0 ? registry : createBuiltinRuleRegistry();
      const entries = activeRegistry.getListEntries();
      const reporter = getRulesReporter({ preset: opts.preset });

      if (ruleName) {
        const rule = entries.find((e) => e.name === ruleName);
        if (!rule) {
          printError(`Rule "${ruleName}" not found.`);
          process.stderr.write(
            pc.dim('Run `ngcompass rules` to list available rules.\n')
          );
          exitWithError();
          return;
        }
        reporter.renderSingleRule(rule);
      } else {
        reporter.render(entries);
      }
    });
}
