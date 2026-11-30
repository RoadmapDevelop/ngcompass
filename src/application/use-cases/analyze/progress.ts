import path from 'node:path';
import pc from 'picocolors';
import { formatDuration, pluralise } from '../../../core/index.js';
import type {
  AnalysisFileProgress,
  ExecutionPlanOutput,
} from '../../../analysis/index.js';

interface FilePhaseAccumulator {
  taskCount: number;
  issueCount: number;
  errorCount: number;
  warningCount: number;
  duration: number;
}

const ZERO_ACC: FilePhaseAccumulator = {
  taskCount: 0,
  issueCount: 0,
  errorCount: 0,
  warningCount: 0,
  duration: 0,
};

function buildExpectedMap(
  plan: ExecutionPlanOutput,
  typeAware: boolean
): Map<string, number> {
  const map = new Map<string, number>();
  for (const task of plan.tasks) {
    const fp = task.filePath;
    if (typeof fp !== 'string' || fp.length === 0) continue;
    const taskIsTypeAware = task.needsTypeChecker || task.needsProjectContext;
    if (taskIsTypeAware !== typeAware) continue;
    map.set(fp, (map.get(fp) ?? 0) + 1);
  }
  return map;
}

function mergeAcc(
  prev: FilePhaseAccumulator | undefined,
  event: AnalysisFileProgress
): FilePhaseAccumulator {
  const base = prev ?? ZERO_ACC;
  return {
    taskCount: base.taskCount + event.taskCount,
    issueCount: base.issueCount + event.issueCount,
    errorCount: base.errorCount + event.errorCount,
    warningCount: base.warningCount + event.warningCount,
    duration: base.duration + event.duration,
  };
}

function combineAcc(
  a: FilePhaseAccumulator | undefined,
  b: FilePhaseAccumulator
): FilePhaseAccumulator {
  if (!a) return b;
  return {
    taskCount: a.taskCount + b.taskCount,
    issueCount: a.issueCount + b.issueCount,
    errorCount: a.errorCount + b.errorCount,
    warningCount: a.warningCount + b.warningCount,
    duration: a.duration + b.duration,
  };
}

function formatProgressLine(
  relativePath: string,
  acc: FilePhaseAccumulator
): string {
  const hasIssues = acc.issueCount > 0;
  const status = hasIssues ? pc.red('❯') : pc.green('❯');
  const dur = hasIssues
    ? pc.red(formatDuration(acc.duration))
    : pc.green(formatDuration(acc.duration));
  if (hasIssues) {
    const issues = `${acc.issueCount.toLocaleString()} ${pluralise(acc.issueCount, 'issue')}`;
    return `${status} ${pc.red(relativePath)}  ${dur}   ${pc.red(issues)}`;
  }
  return `${status} ${pc.dim(relativePath)}  ${dur}`;
}

interface FileProgressState {
  readonly cwd: string;
  readonly writeLine: (line: string) => void;
  readonly syntaxExpected: ReadonlyMap<string, number>;
  readonly typeAwareExpected: ReadonlyMap<string, number>;
  readonly syntaxDone: Map<string, FilePhaseAccumulator>;
  readonly typeAwareDone: Map<string, FilePhaseAccumulator>;
  readonly syntaxPrinted: Set<string>;
  readonly finalPrinted: Set<string>;
}

interface ProgressPrintEntry {
  readonly filePath: string;
  readonly acc: FilePhaseAccumulator;
  readonly isFinal: boolean;
}

function printFileProgress(
  state: FileProgressState,
  entry: ProgressPrintEntry
): void {
  if (state.finalPrinted.has(entry.filePath)) return;
  const guard = entry.isFinal ? state.finalPrinted : state.syntaxPrinted;
  if (guard.has(entry.filePath)) return;
  guard.add(entry.filePath);
  const relativePath = path.relative(state.cwd, entry.filePath) || entry.filePath;
  state.writeLine(formatProgressLine(relativePath, entry.acc));
}

function handleSyntaxProgress(
  state: FileProgressState,
  event: AnalysisFileProgress
): void {
  const fp = event.filePath;
  const acc = mergeAcc(state.syntaxDone.get(fp), event);
  state.syntaxDone.set(fp, acc);
  const expected = state.syntaxExpected.get(fp) ?? acc.taskCount;
  if (acc.taskCount < expected) return;
  printFileProgress(state, {
    filePath: fp,
    acc,
    isFinal: !state.typeAwareExpected.has(fp),
  });
}

function handleTypeAwareProgress(
  state: FileProgressState,
  event: AnalysisFileProgress
): void {
  const fp = event.filePath;
  const acc = mergeAcc(state.typeAwareDone.get(fp), event);
  state.typeAwareDone.set(fp, acc);
  const expected = state.typeAwareExpected.get(fp) ?? acc.taskCount;
  if (acc.taskCount < expected) return;
  printFileProgress(state, {
    filePath: fp,
    acc: combineAcc(state.syntaxDone.get(fp), acc),
    isFinal: true,
  });
}

function handleCombinedProgress(
  state: FileProgressState,
  event: AnalysisFileProgress
): void {
  const fp = event.filePath;
  const totalExpected =
    (state.syntaxExpected.get(fp) ?? 0) + (state.typeAwareExpected.get(fp) ?? 0);
  const acc = mergeAcc(state.syntaxDone.get(fp), event);
  state.syntaxDone.set(fp, acc);
  if (acc.taskCount < (totalExpected || acc.taskCount)) return;
  printFileProgress(state, { filePath: fp, acc, isFinal: true });
}

function dispatchFileProgress(
  state: FileProgressState,
  event: AnalysisFileProgress
): void {
  if (state.finalPrinted.has(event.filePath)) return;
  if (event.typeAware === false) {
    handleSyntaxProgress(state, event);
    return;
  }
  if (event.typeAware === true) {
    handleTypeAwareProgress(state, event);
    return;
  }
  handleCombinedProgress(state, event);
}

export function createFileProgressLogger(
  plan: ExecutionPlanOutput,
  writeLine: (line: string) => void,
  cwd: string
): (event: AnalysisFileProgress) => void {
  const state: FileProgressState = {
    cwd,
    writeLine,
    syntaxExpected: buildExpectedMap(plan, false),
    typeAwareExpected: buildExpectedMap(plan, true),
    syntaxDone: new Map(),
    typeAwareDone: new Map(),
    syntaxPrinted: new Set(),
    finalPrinted: new Set(),
  };

  return (event: AnalysisFileProgress): void => {
    dispatchFileProgress(state, event);
  };
}
