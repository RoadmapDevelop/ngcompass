import { buildIndexes } from '../incremental-analysis/indexes.js';
import type {
  ExecutionPlanOutput,
  FileAnalysisUnit,
  FileInput,
  RuleTask,
  Task,
} from '../models/index.js';

const CURRENT_VERSION = 2;

type CompactOptionValue = Readonly<Record<string, unknown>>;
type CompactInput = [fileId: number, hashId: number, needsAstFlag: number];
type CompactRuleTask = [
  ruleId: number,
  severity: RuleTask['severity'],
  optId: number,
  cacheKeyId: number,
  ts: CompactInput,
  tpl?: CompactInput,
  styles?: CompactInput[],
  spec?: CompactInput,

  needsTypeChecker?: number,

  needsProjectContext?: number,
];
type CompactUnit = [
  fileId: number,
  fileType: FileAnalysisUnit['file']['type'],
  fileHashId: number,
  tasks: CompactRuleTask[],
];

interface CompactPlan {
  v: number;
  r: string[];
  o: CompactOptionValue[];
  f: string[];
  h: string[];
  t: CompactUnit[];
}

interface PlanInterners {
  readonly rules: StringInterner;
  readonly files: StringInterner;
  readonly hashes: StringInterner;
  readonly options: ReferenceInterner<CompactOptionValue>;
}

interface PlanTables {
  readonly rules: string[];
  readonly files: string[];
  readonly hashes: string[];
  readonly options: CompactOptionValue[];
}

export const serializePlan = (output: ExecutionPlanOutput): CompactPlan => {
  const interners: PlanInterners = {
    rules: new StringInterner(),
    files: new StringInterner(),
    hashes: new StringInterner(),
    options: new ReferenceInterner<CompactOptionValue>(),
  };

  const units = Object.values(output.plan).map((unit) =>
    serializeUnit(unit, interners)
  );

  return {
    v: CURRENT_VERSION,
    r: interners.rules.values(),
    o: interners.options.values(),
    f: interners.files.values(),
    h: interners.hashes.values(),
    t: units,
  };
};

export const deserializePlan = (compact: CompactPlan): ExecutionPlanOutput => {
  const tables: PlanTables = {
    rules: compact.r,
    options: compact.o,
    files: compact.f,
    hashes: compact.h,
  };

  const plan: Record<string, FileAnalysisUnit> = {};
  const allTasks: Task[] = [];

  for (const unitData of compact.t) {
    const { filePath, fileType, fileHash, ruleTasks } = deserializeUnit(
      unitData,
      tables
    );
    plan[filePath] = {
      file: { path: filePath, type: fileType, hash: fileHash },
      tasks: ruleTasks,
    };
    for (const rt of ruleTasks) allTasks.push(toTask(filePath, rt));
  }

  const indexes = buildIndexes(plan, allTasks);
  return { tasks: allTasks, plan, indexes, skippedTasks: [] };
};

const serializeUnit = (
  unit: FileAnalysisUnit,
  interners: PlanInterners
): CompactUnit => {
  const fileId = interners.files.id(unit.file.path);
  const fileHashId = interners.hashes.idOrMinusOne(unit.file.hash);
  const tasks = unit.tasks.map((task) => serializeRuleTask(task, interners));
  return [fileId, unit.file.type, fileHashId, tasks];
};

const serializeRuleTask = (
  task: RuleTask,
  interners: PlanInterners
): CompactRuleTask => {
  const { rules, files, hashes, options } = interners;
  const ts = encodeInput(task.inputs.typescript, files, hashes);
  const tpl = task.inputs.template
    ? encodeInput(task.inputs.template, files, hashes)
    : undefined;
  const styles =
    task.inputs.styles && task.inputs.styles.length > 0
      ? task.inputs.styles.map((s) => encodeInput(s, files, hashes))
      : undefined;
  const spec = task.inputs.spec
    ? encodeInput(task.inputs.spec, files, hashes)
    : undefined;

  return [
    rules.id(task.ruleName),
    task.severity,
    options.id(task.options),
    hashes.idOrMinusOne(task.cacheKey),
    ts,
    tpl,
    styles,
    spec,
    task.needsTypeChecker ? 1 : 0,
    task.needsProjectContext ? 1 : 0,
  ];
};

const encodeInput = (
  input: FileInput,
  files: StringInterner,
  hashes: StringInterner
): CompactInput => [
  files.id(input.path),
  hashes.idOrMinusOne(input.hash),
  input.needsAst ? 1 : 0,
];

const deserializeUnit = (
  unitData: CompactUnit,
  tables: PlanTables
): {
  filePath: string;
  fileType: FileAnalysisUnit['file']['type'];
  fileHash: string;
  ruleTasks: RuleTask[];
} => {
  const [fileId, fileType, fileHashId, tasksData] = unitData;
  const filePath = tables.files[fileId];
  const fileHash = decodeHash(fileHashId, tables.hashes);
  const ruleTasks = tasksData.map((taskData) =>
    deserializeRuleTask(taskData, tables)
  );
  return { filePath, fileType, fileHash, ruleTasks };
};

const deserializeRuleTask = (
  tData: CompactRuleTask,
  tables: PlanTables
): RuleTask => {
  const [
    ruleId, severity, optId, cacheKeyId,
    tsCompact, tplCompact, stylesCompact, specCompact,
    typeCheckerFlag, projectContextFlag,
  ] = tData;
  const { rules, files, hashes, options } = tables;

  const inputs: RuleTask['inputs'] = {
    typescript: decodeInput(tsCompact, files, hashes),
  };
  if (tplCompact) inputs.template = decodeInput(tplCompact, files, hashes);
  if (stylesCompact) {
    inputs.styles = stylesCompact.map((s) => decodeInput(s, files, hashes));
  }
  if (specCompact) inputs.spec = decodeInput(specCompact, files, hashes);

  return {
    ruleName: rules[ruleId],
    severity,
    options: options[optId],
    cacheKey: decodeHash(cacheKeyId, hashes),
    inputs,
    needsTypeChecker: typeCheckerFlag === 1 ? true : undefined,
    needsProjectContext: projectContextFlag === 1 ? true : undefined,
  };
};

const decodeInput = (
  d: CompactInput,
  files: string[],
  hashes: string[]
): FileInput => ({
  path: files[d[0]],
  hash: decodeHash(d[1], hashes),
  needsAst: d[2] === 1,
});

const decodeHash = (hashId: number, hashes: string[]): string =>
  hashId >= 0 ? hashes[hashId] : '';

const toTask = (filePath: string, ruleTask: RuleTask): Task => ({
  taskId: ruleTask.cacheKey,
  filePath,
  ruleName: ruleTask.ruleName,
  severity: ruleTask.severity,
  options: ruleTask.options,
  inputs: ruleTask.inputs,
  needsTypeChecker: ruleTask.needsTypeChecker,
  needsProjectContext: ruleTask.needsProjectContext,
});

class StringInterner {
  private readonly map = new Map<string, number>();
  private readonly list: string[] = [];

  public id(value: string): number {
    const existing = this.map.get(value);
    if (existing !== undefined) return existing;
    const next = this.list.length;
    this.map.set(value, next);
    this.list.push(value);
    return next;
  }

  public idOrMinusOne(value: string): number {
    if (!value) return -1;
    return this.id(value);
  }

  public values(): string[] {
    return this.list;
  }
}

class ReferenceInterner<T> {
  private readonly map = new Map<T, number>();
  private readonly list: T[] = [];

  public id(value: T): number {
    const existing = this.map.get(value);
    if (existing !== undefined) return existing;
    const next = this.list.length;
    this.map.set(value, next);
    this.list.push(value);
    return next;
  }

  public values(): T[] {
    return this.list;
  }
}

export { CURRENT_VERSION as PLAN_SCHEMA_VERSION };
