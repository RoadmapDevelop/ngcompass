import { Command } from 'commander';
import { type CacheContext } from '../../infrastructure/index.js';
import {
  createNgCompass,
  type NgCompassApplication,
  type AnalyzeOptions,
} from '../../application/index.js';
import { executeAnalyzeCommand } from './analyze-action.js';

function addAnalyzeOutputOptions(command: Command): Command {
  return command
    .option('-p, --profile <name>', 'Configuration profile to run')
    .option('--force', 'Ignore cached results and re-run all checks')
    .option(
      '--format <fmt>',
      'Reporter format: console | json | sarif | html | ui'
    )
    .option('--compact', 'Use compact, ESLint-style output')
    .option(
      '-q, --quiet',
      'Show summary counts only, suppress violation details'
    )
    .option('--no-recommendation', 'Suppress fix recommendations from output')
    .option(
      '--output <path>',
      'Output path for UI reports (default: ngcompass-report.html)'
    );
}

function addAnalyzeExecutionOptions(command: Command): Command {
  return command
    .option(
      '--rule <id>',
      'Run only one rule (useful for debugging or focused checks)'
    )
    .option(
      '--baseline [path]',
      'Hide violations recorded in a baseline file and report only new ones'
    )
    .option('--no-baseline', 'Ignore the configured baseline for this run')
    .option(
      '--max-workers <n>',
      'Cap the number of worker threads (lower = less memory, e.g. --max-workers 2)'
    )
    .option(
      '--skip-type-check',
      'Skip rules that require the TypeScript type checker (fastest, lowest memory)'
    );
}

export function registerAnalyzeCommand(
  program: Command,
  target: NgCompassApplication | CacheContext
): void {
  const app =
    'createReporter' in target ? target : createNgCompass({ cache: target });
  const command = program
    .command('analyze')
    .description(
      'Analyze your project and report rule violations and architecture risks'
    );

  addAnalyzeOutputOptions(command);
  addAnalyzeExecutionOptions(command);

  command.action((options: AnalyzeOptions) =>
    executeAnalyzeCommand(app, options)
  );
}
