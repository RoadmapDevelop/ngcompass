import { Command } from 'commander';
import type { CacheContext } from '@ngcompass/cache';
import {
  createNgCompass,
  type NgCompassApplication,
} from '../application/composition/create-ngcompass.js';
import { registerInitCommand } from './init.js';
import { registerAnalyzeCommand } from './analyze/index.js';
import { registerConfigCommand } from './config.js';
import { registerCacheCommand } from './cache.js';
import { registerBaselineCommand } from './baseline.js';
import { registerRulesCommand } from './rules.js';
import { registerCircularCommand } from './circular.js';
import { registerGraphCommand } from './graph.js';
import { registerComplexityCommand } from './complexity.js';
import { registerVisualizeCommand } from './visualize.js';

function isApplication(
  target: NgCompassApplication | CacheContext
): target is NgCompassApplication {
  return 'createReporter' in target && 'frameworks' in target;
}

export function registerCommands(
  program: Command,
  target: NgCompassApplication | CacheContext
): void {
  const app = isApplication(target)
    ? target
    : createNgCompass({ cache: target });
  const { cache } = app;

  registerInitCommand(program, cache);
  registerAnalyzeCommand(program, app);
  registerConfigCommand(program, cache);
  registerCacheCommand(program, cache);
  registerBaselineCommand(program, app);
  registerRulesCommand(program, app.ruleRegistry);
  registerCircularCommand(program, cache);
  registerGraphCommand(program, cache);
  registerComplexityCommand(program, cache);
  registerVisualizeCommand(program);
}
