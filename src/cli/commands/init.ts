import { Command } from 'commander';
import { getConfigReporter } from '../../reporters/index.js';
import { CacheContext } from '../../infrastructure/index.js';
import { initConfig } from '../../application/index.js';
import { exitWithError, printError } from '../../application/index.js';

interface InitOptions {
  readonly cwd: string;
  readonly force?: boolean;
}

export function registerInitCommand(
  program: Command,
  _cache: CacheContext
): void {
  program
    .command('init')
    .description(
      'Create a starter ngcompass configuration in the current project'
    )
    .option('-f, --force', 'Overwrite an existing configuration file')
    .option(
      '--cwd <path>',
      'Project directory where the configuration will be created',
      process.cwd()
    )
    .action(async (options: InitOptions) => {
      try {
        const result = await initConfig({
          cwd: options.cwd,
          force: options.force,
        });

        const reporter = getConfigReporter();
        await reporter.renderInitResult(result);

        if (!result.success && !result.alreadyExists) {
          exitWithError();
        }
      } catch (error: unknown) {
        printError('Error initializing configuration', error);
        exitWithError();
      }
    });
}
