import process from 'node:process';
import { Command } from 'commander';
import { getConfigReporter } from '../../reporters/index.js';
import { CacheContext } from '../../infrastructure/index.js';
import { validateConfig } from '../../application/index.js';
import { exitWithError, printError } from '../../application/index.js';

interface ConfigHealthOptions {
  readonly profile?: string;
  readonly cache?: boolean;
}

export function registerConfigCommand(
  program: Command,
  cache: CacheContext
): void {
  const configGroup = program
    .command('config')
    .description('Inspect and validate ngcompass configuration');

  configGroup
    .command('health')
    .description('Run semantic validation checks for the active configuration')
    .option('-p, --profile <name>', 'Configuration profile to validate')
    .action(async (options: ConfigHealthOptions) => {
      try {
        const result = await validateConfig({
          cwd: process.cwd(),
          cache: options.cache ? cache : undefined,
          profile: options.profile,
        });

        const reporter = getConfigReporter();
        await reporter.renderHealthReport(result.report);

        if (!result.report.valid) {
          exitWithError();
        }
      } catch (error: unknown) {
        printError('Error', error);
        exitWithError();
      }
    });
}
