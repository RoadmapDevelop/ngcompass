import { type ResolvedRule } from '../../../core/index.js';
import { calculateTaskId, hashFile } from '../task-identity/hashing.js';
import { discoverResources } from '../resource-discovery/resources.js';
import type {
  FileInput,
  FileType,
  Task,
  TaskBuilderContext,
  TaskInputs,
} from '../models/index.js';

export const shouldApplyRule = (
  rule: ResolvedRule,
  fileType: FileType
): boolean => {
  const { dependencyType } = rule.metadata;

  if (dependencyType === 'standalone' || dependencyType === 'imports') {
    return isTypescriptLike(fileType);
  }
  if (dependencyType === 'component') {
    return (
      fileType === 'component' ||
      fileType === 'directive' ||
      fileType === 'angular-class'
    );
  }
  if (dependencyType === 'styles') return fileType === 'component';
  if (dependencyType === 'spec') return fileType === 'spec';
  return false;
};

export const filterRulesByAstRequirement = (
  rules: ReadonlyMap<string, ResolvedRule>,
  astType: 'tsAst' | 'htmlAst' | 'cssAst' | 'typeChecker' | 'projectContext'
): ReadonlyArray<ResolvedRule> => {
  const filtered: ResolvedRule[] = [];
  for (const rule of rules.values()) {
    if (rule.metadata.requires[astType]) filtered.push(rule);
  }
  return filtered;
};

export const groupRulesByDependencyType = (
  rules: ReadonlyMap<string, ResolvedRule>
): Readonly<Record<string, ReadonlyArray<ResolvedRule>>> => {
  const groups: Record<string, ResolvedRule[]> = {
    standalone: [],
    component: [],
    styles: [],
    imports: [],
    spec: [],
  };
  for (const rule of rules.values()) {
    groups[rule.metadata.dependencyType].push(rule);
  }
  return groups;
};

export interface BuildTaskInput {
  readonly filePath: string;
  readonly fileType: FileType;
  readonly rule: ResolvedRule;
  readonly context?: TaskBuilderContext;
}

export interface BuildTasksForFileInput {
  readonly filePath: string;
  readonly fileType: FileType;
  readonly rules: ReadonlyMap<string, ResolvedRule>;
  readonly context?: TaskBuilderContext;
}

export const buildTask = async (
  input: BuildTaskInput
): Promise<Task | null> => {
  const { filePath, fileType, rule, context } = input;
  if (!isRuleApplicable(rule, fileType)) {
    return null;
  }

  const requirements = resolveAstRequirements(rule);
  const inputs = await buildTaskInputsWithHashes(filePath, rule, context);
  const taskId = calculateTaskId({
    ruleName: rule.name,
    inputs,
    options: rule.options,
    ctx: context?.cacheKeyCtx,
  });

  return {
    taskId,
    ruleName: rule.name,
    filePath,
    severity: rule.severity,
    options: rule.options,
    inputs,
    needsTypeChecker: requirements.needsTypeChecker,
    needsProjectContext: requirements.needsProjectContext || undefined,
  };
};

export const buildTasksForFileTaskCentric = async (
  input: BuildTasksForFileInput
): Promise<ReadonlyArray<Task>> => {
  const tasks: Task[] = [];
  for (const rule of input.rules.values()) {
    const task = await buildTask({
      filePath: input.filePath,
      fileType: input.fileType,
      rule,
      context: input.context,
    });
    if (task) tasks.push(task);
  }
  return tasks;
};

const isTypescriptLike = (fileType: FileType): boolean =>
  fileType !== 'template' &&
  fileType !== 'style' &&
  fileType !== 'config' &&
  fileType !== 'unknown';

const isRuleApplicable = (rule: ResolvedRule, fileType: FileType): boolean => {
  if (!shouldApplyRule(rule, fileType)) return false;
  if (rule.severity === 'off') return false;
  return true;
};

const resolveAstRequirements = (rule: ResolvedRule) => {
  const requires = rule.metadata.requires;
  return {
    needsTsAst: Boolean(requires.tsAst),
    needsHtmlAst: Boolean(requires.htmlAst),
    needsCssAst: Boolean(requires.cssAst),
    needsSpecAst: Boolean(requires.specAst),
    needsTypeChecker: Boolean(requires.typeChecker),
    needsProjectContext: Boolean(requires.projectContext),
  };
};

interface ResolvedInputContext {
  readonly filePath: string;
  readonly discovered: TaskInputs;
  readonly rule: ResolvedRule;
  readonly requirements: ReturnType<typeof resolveAstRequirements>;
  readonly tsHash: string;
  readonly context?: TaskBuilderContext;
}

const buildTaskInputsWithHashes = async (
  filePath: string,
  rule: ResolvedRule,
  context?: TaskBuilderContext
): Promise<TaskInputs> => {
  const requirements = resolveAstRequirements(rule);
  const discovered = await getOrDiscoverResources(filePath, context);
  const typescript = await buildHashedInput(
    discovered.typescript.path,
    requirements.needsTsAst,
    context
  );
  const inputs: TaskInputs = { typescript };
  const inputCtx: ResolvedInputContext = {
    filePath,
    discovered,
    rule,
    requirements,
    tsHash: typescript.hash,
    context,
  };

  const template = buildTemplateInput(inputCtx);
  if (template) inputs.template = template;

  const styles = await buildStyleInputs(inputCtx);
  if (styles) inputs.styles = styles;

  const spec = await buildSpecInput(discovered, requirements, context);
  if (spec) inputs.spec = spec;

  return inputs;
};

const buildInputsFromGraphNode = (
  filePath: string,
  node: { readonly templatePath?: string; readonly stylePaths: readonly string[]; readonly specPath?: string }
): TaskInputs => {
  const inputs: TaskInputs = {
    typescript: { path: filePath, hash: '', needsAst: false },
    styles: node.stylePaths.map((p) => ({ path: p, hash: '', needsAst: false })),
  };
  if (node.templatePath) {
    inputs.template = { path: node.templatePath, hash: '', needsAst: false };
  }
  if (node.specPath) {
    inputs.spec = { path: node.specPath, hash: '', needsAst: false };
  }
  return inputs;
};

const getOrDiscoverResources = async (
  filePath: string,
  context?: TaskBuilderContext
): Promise<TaskInputs> => {
  const cached = context?.resourceCache?.get(filePath);
  if (cached) return cached;

  const node = context?.componentGraph?.getResources(filePath);
  if (node) {
    if (context?.graphStats) context.graphStats.hits++;
    const inputs = buildInputsFromGraphNode(filePath, node);
    context?.resourceCache?.set(filePath, inputs);
    return inputs;
  }
  if (context?.componentGraph && context.graphStats) context.graphStats.misses++;
  if (context?.graphStats) context.graphStats.fallbacks++;

  const discovered = await discoverResources({
    tsFilePath: filePath,
    needsTsAst: true,
    needsHtmlAst: true,
    needsCssAst: true,
    needsSpecAst: true,
    directoryCache: context?.directoryCache,
    fs: context?.fs,
  });
  context?.resourceCache?.set(filePath, discovered);
  return discovered;
};

const buildHashedInput = async (
  filePath: string,
  needsAst: boolean,
  context?: TaskBuilderContext
): Promise<FileInput> => ({
  path: filePath,
  hash: await hashFile(filePath, context?.hashCache, context?.fs),
  needsAst,
});

const buildTemplateInput = (
  ctx: ResolvedInputContext
): FileInput | undefined => {
  const { dependencyType } = ctx.rule.metadata;
  const needsAst =
    ctx.requirements.needsHtmlAst &&
    (dependencyType === 'component' || dependencyType === 'styles');

  if (ctx.discovered.template) {
    return {
      path: ctx.discovered.template.path,
      hash:
        ctx.context?.hashCache?.get(ctx.discovered.template.path) ??
        ctx.discovered.template.hash ??
        '',
      needsAst,
    };
  }

  if (dependencyType === 'component' && ctx.requirements.needsHtmlAst) {
    return { path: ctx.filePath, hash: ctx.tsHash, needsAst: true };
  }

  return undefined;
};

const buildStyleInputs = async (
  ctx: ResolvedInputContext
): Promise<FileInput[] | undefined> => {
  if (!ctx.discovered.styles || ctx.discovered.styles.length === 0) return undefined;
  const needsAst =
    ctx.requirements.needsCssAst && ctx.rule.metadata.dependencyType === 'styles';
  return Promise.all(
    ctx.discovered.styles.map((s) => buildHashedInput(s.path, needsAst, ctx.context))
  );
};

const buildSpecInput = async (
  discovered: TaskInputs,
  requirements: { needsSpecAst: boolean },
  context?: TaskBuilderContext
): Promise<FileInput | undefined> => {
  if (!discovered.spec) return undefined;
  return buildHashedInput(
    discovered.spec.path,
    requirements.needsSpecAst,
    context
  );
};
