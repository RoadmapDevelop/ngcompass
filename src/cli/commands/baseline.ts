import process from 'node:process';
import { Command } from 'commander';
import pc from 'picocolors';
import {
  createEmptyBaseline,
  loadBaseline,
  mergeIntoBaseline,
  pruneBaseline,
  summarizeBaseline,
} from '../../application/index.js';
import type { CacheContext } from '../../infrastructure/index.js';
import { getBaselineReporter, getReporter } from '../../reporters/index.js';
import { describeBaselineError } from '../../application/index.js';
import { loadConfigurationStep } from '../../application/index.js';
import { exitWithError } from '../../application/index.js';
import {
  createNgCompass,
  type NgCompassApplication,
} from '../../application/index.js';
import {
  countUnscannedBaselineEntries,
  failBaseline,
  parseBaselineTop,
  readExistingOrEmptyBaseline,
  relativeBaselinePath,
  resolveBaselineOptionPath,
  runBaselineColdAnalysis,
  writeBaselineLine,
  writeBaselineResult,
  type BaselineCommandOptions,
} from '../../application/index.js';

export function registerBaselineCommand(
  program: Command,
  target: NgCompassApplication | CacheContext
): void {
  const app =
    'ruleRegistry' in target ? target : createNgCompass({ cache: target });
  const baselineCmd = program
    .command('baseline')
    .description(
      'Record existing violations so CI fails only on newly introduced ones'
    );

  registerCreate(baselineCmd, app);
  registerUpdate(baselineCmd, app);
  registerPrune(baselineCmd, app);
  registerShow(baselineCmd, app);
}

function withAnalysisOptions(command: Command): Command {
  return command
    .option('-p, --profile <name>', 'Configuration profile to run')
    .option('--path <path>', 'Baseline file path')
    .option('--max-workers <n>', 'Cap the number of worker threads')
    .option('--skip-type-check', 'Skip rules that require the type checker')
    .option('--debug', 'Print debug diagnostics');
}

function registerCreate(baselineCmd: Command, app: NgCompassApplication): void {
  withAnalysisOptions(
    baselineCmd
      .command('create')
      .description('Record every current violation as the baseline')
  )
    .option('--rule <id>', 'Record only one rule')
    .option('--force', 'Overwrite an existing baseline file')
    .action(async (options: BaselineCommandOptions) => {
      const run = await runBaselineColdAnalysis(options, app);
      if (!run) return;

      const baselinePath = resolveBaselineOptionPath(options, run.config);
      const existing = await loadBaseline(baselinePath, process.cwd());

      if (existing.ok && !options.force) {
        failBaseline(
          `A baseline already exists at ${relativeBaselinePath(baselinePath)}. Use 'ngcompass baseline update' to refresh it, or --force to replace it.`
        );
        return;
      }

      const baseline = mergeIntoBaseline(
        createEmptyBaseline(),
        run.analysis.results,
        run.scope,
        process.cwd()
      );
      await writeBaselineResult(baseline, baselinePath, run.scope);
    });
}

function registerUpdate(baselineCmd: Command, app: NgCompassApplication): void {
  withAnalysisOptions(
    baselineCmd
      .command('update')
      .description('Refresh baseline counts for the rules and files scanned')
  )
    .option('--rule <id>', 'Update only one rule, leaving the rest untouched')
    .action(async (options: BaselineCommandOptions) => {
      const run = await runBaselineColdAnalysis(options, app);
      if (!run) return;

      const baselinePath = resolveBaselineOptionPath(options, run.config);
      const existing = await readExistingOrEmptyBaseline(baselinePath);
      if (!existing) return;

      const baseline = mergeIntoBaseline(
        existing,
        run.analysis.results,
        run.scope,
        process.cwd()
      );
      const kept = countUnscannedBaselineEntries(existing, run.scope);
      await writeBaselineResult(baseline, baselinePath, run.scope);

      if (kept > 0) {
        writeBaselineLine(
          pc.dim(
            `  ${kept} file${kept === 1 ? '' : 's'} in the baseline were not scanned in this run - entries kept.`
          )
        );
      }
    });
}

function registerPrune(baselineCmd: Command, app: NgCompassApplication): void {
  withAnalysisOptions(
    baselineCmd
      .command('prune')
      .description('Lower baseline counts to reality and drop stale entries')
  ).action(async (options: BaselineCommandOptions) => {
    const run = await runBaselineColdAnalysis(options, app);
    if (!run) return;

    const baselinePath = resolveBaselineOptionPath(options, run.config);
    const existing = await loadBaseline(baselinePath, process.cwd());
    if (!existing.ok) {
      failBaseline(describeBaselineError(existing.error));
      return;
    }

    const outcome = pruneBaseline(
      existing.data,
      run.analysis.results,
      run.scope,
      process.cwd()
    );
    await writeBaselineResult(outcome.baseline, baselinePath, run.scope);

    for (const rename of outcome.renamed) {
      writeBaselineLine(pc.dim(`  moved: ${rename.from} -> ${rename.to}`));
    }
    if (outcome.removedFiles.length > 0) {
      writeBaselineLine(
        pc.dim(
          `  removed ${outcome.removedFiles.length} entr${outcome.removedFiles.length === 1 ? 'y' : 'ies'} for files that no longer exist`
        )
      );
    }
  });
}

function registerShow(baselineCmd: Command, app: NgCompassApplication): void {
  baselineCmd
    .command('show')
    .description('List the violations currently hidden by the baseline')
    .option('-p, --profile <name>', 'Configuration profile to run')
    .option('--path <path>', 'Baseline file path')
    .option('--top <n>', 'Files to list under each rule (default 3)')
    .action(async (options: BaselineCommandOptions) => {
      const reporter = getReporter('console', {});
      const configResult = await loadConfigurationStep(
        { profile: options.profile },
        app.cache,
        reporter,
        app.ruleRegistry
      );
      if (!configResult) {
        exitWithError();
        return;
      }

      const baselinePath = resolveBaselineOptionPath(options, configResult.config);
      const loaded = await loadBaseline(baselinePath, process.cwd());
      if (!loaded.ok) {
        failBaseline(describeBaselineError(loaded.error));
        return;
      }

      getBaselineReporter().renderBaseline(
        summarizeBaseline(
          loaded.data,
          relativeBaselinePath(baselinePath),
          parseBaselineTop(options.top)
        )
      );
    });
}
