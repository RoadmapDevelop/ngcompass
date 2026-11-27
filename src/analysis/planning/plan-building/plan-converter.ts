/**
 * @fileoverview Converts task lists into file-centric ExecutionPlan structures
 * and empty/precomputed plan outputs (ARC-23).
 */
import type { AnalysisResult, ResolvedRule } from '../../../core/index.js';
import { detectFileType } from '../file-type.js';
import { calculateFileHash } from '../task-identity/hashing.js';
import type {
  ExecutionPlanOutput,
  FileAnalysisUnit,
  FileType,
  RuleTask,
  Task,
} from '../models/index.js';

export const groupTasksByFile = (
  tasks: ReadonlyArray<Task>
): Map<string, Task[]> => {
  const map = new Map<string, Task[]>();
  for (const task of tasks) {
    const list = map.get(task.filePath);
    if (list) list.push(task);
    else map.set(task.filePath, [task]);
  }
  return map;
};

export const getOrDetectFileType = (
  filePath: string,
  cache?: Map<string, FileType>
): FileType => {
  if (!cache) return detectFileType(filePath);
  const cached = cache.get(filePath);
  if (cached) return cached;
  const detected = detectFileType(filePath);
  cache.set(filePath, detected);
  return detected;
};

const collectApplicableRulesFromTasks = (
  tasks: ReadonlyArray<Task>,
  rules: ReadonlyMap<string, ResolvedRule>
): ResolvedRule[] => {
  const ruleNamesInFile = new Set(tasks.map((t) => t.ruleName));
  const applicable: ResolvedRule[] = [];
  for (const ruleName of ruleNamesInFile) {
    const rule = rules.get(ruleName);
    if (rule) applicable.push(rule);
  }
  return applicable;
};

const calculateHashFromTasks = (
  tasks: ReadonlyArray<Task>,
  applicableRules: ResolvedRule[]
): string => {
  if (tasks.length === 0) return '';
  return calculateFileHash(tasks[0].inputs, applicableRules);
};

export const convertTasksToPlan = (
  tasks: ReadonlyArray<Task>,
  rules: ReadonlyMap<string, ResolvedRule>,
  fileTypeCache?: Map<string, FileType>
): Record<string, FileAnalysisUnit> => {
  const tasksByFile = groupTasksByFile(tasks);
  const plan: Record<string, FileAnalysisUnit> = {};

  for (const [filePath, fileTasks] of tasksByFile) {
    const fileType = getOrDetectFileType(filePath, fileTypeCache);
    const applicableRules = collectApplicableRulesFromTasks(fileTasks, rules);
    const hash = calculateHashFromTasks(fileTasks, applicableRules);

    const ruleTasks: RuleTask[] = fileTasks.map((task) => ({
      ruleName: task.ruleName,
      severity: task.severity,
      options: task.options,
      cacheKey: task.taskId,
      inputs: task.inputs,
      needsTypeChecker: task.needsTypeChecker,
      needsProjectContext: task.needsProjectContext,
    }));

    plan[filePath] = {
      file: { path: filePath, type: fileType, hash },
      tasks: ruleTasks,
    };
  }

  return plan;
};

export const emptyIndexes = (): ExecutionPlanOutput['indexes'] => ({
  filesNeedingTsAst: [],
  filesNeedingHtmlAst: [],
  filesNeedingCssAst: [],
  filesNeedingTypeChecker: [],
  tasksByFile: {},
  tasksByRule: {},
  tasksBySeverityLevel: { off: [], warn: [], error: [] },
  filesByType: {
    component: [],
    directive: [],
    pipe: [],
    service: [],
    module: [],
    guard: [],
    logic: [],
    'angular-class': [],
    spec: [],
    template: [],
    style: [],
    config: [],
    unknown: [],
  },
  tasksBySeverity: { off: 0, warn: 0, error: 0 },
  stats: {
    totalFiles: 0,
    totalTasks: 0,
    avgTasksPerFile: 0,
    filesWithTemplates: 0,
    filesWithStyles: 0,
    filesWithSpecs: 0,
  },
});

export const buildPrecomputedOutput = (
  globalHash: string,
  precomputedAnalysis: AnalysisResult
): ExecutionPlanOutput => ({
  tasks: [],
  plan: {},
  indexes: emptyIndexes(),
  skippedTasks: [],
  globalHash,
  precomputedAnalysis,
});
