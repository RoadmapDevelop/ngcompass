import {
  debug,
  Locator,
  RuleContext,
  TemplateAst,
  ProjectContext,
  ComponentCrossRef,
} from '../../core/index.js';
import ts from 'typescript';
import type { ExecutionContext } from '../models/index.js';
import {
  extractPublicMembers,
  extractSignalMembers,
  extractTemplateReferences,
} from './component-member-extractor.js';

const describeError = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

interface ResolvedTemplateBundle {
  readonly template?: TemplateAst;
  readonly templateFilePath?: string;
  readonly templateFileContent?: string;
  readonly templateLocator?: Locator;
}

export class RuleContextFactory {
  constructor(private readonly context: ExecutionContext) {}

  async build(
    filePath: string,
    options: Record<string, unknown>,
    needsTemplate: boolean
  ): Promise<RuleContext> {
    const [fileContent, program] = await Promise.all([
      this.context.readFile(filePath),
      this.context.getProgram(filePath),
    ]);
    const typeChecker = this.context.getTypeChecker
      ? await this.context.getTypeChecker(filePath)
      : undefined;
    const project = this.context.getProjectContext?.();
    const angularTypes = this.context.getAngularTypes?.();
    const sourceFile = this.context.getTsSourceFile?.(filePath);
    const tpl = await this.resolveTemplateBundle(filePath, needsTemplate, project);
    const crossRef = project
      ? await this.buildCrossRef(filePath, tpl.template, project)
      : undefined;

    return {
      filePath,
      fileContent,
      sourceFile,
      locator: new Locator(fileContent),
      program,
      typeChecker,
      ...tpl,
      options,
      project,
      crossRef,
      angularTypes,
    };
  }

  private async resolveTemplateBundle(
    filePath: string,
    needsTemplate: boolean,
    project: ProjectContext | undefined
  ): Promise<ResolvedTemplateBundle> {
    if (!needsTemplate) return {};
    const inlineTemplate = await this.context.getTemplate(filePath);
    if (inlineTemplate || !project) return { template: inlineTemplate };

    const templateFilePath = this.resolveExternalTemplatePath(filePath, project);
    if (!templateFilePath) return {};

    const [template, templateFileContent] = await Promise.all([
      this.context.getTemplate(templateFilePath),
      this.context.readFile(templateFilePath),
    ]);
    return {
      template,
      templateFilePath,
      templateFileContent,
      templateLocator: new Locator(templateFileContent),
    };
  }

  private resolveExternalTemplatePath(
    filePath: string,
    project: ProjectContext
  ): string | undefined {
    const componentPath = filePath.endsWith('.component.ts')
      ? filePath
      : project.templateToComponent.get(filePath);

    if (!componentPath) return undefined;
    return project.componentGraph.get(componentPath)?.templatePath;
  }

  private async buildCrossRef(
    filePath: string,
    loadedTemplate: TemplateAst | undefined,
    project: ProjectContext
  ): Promise<ComponentCrossRef | undefined> {
    const componentPath = filePath.endsWith('.component.ts')
      ? filePath
      : project.templateToComponent.get(filePath);
    if (!componentPath) return undefined;

    const cluster = project.componentGraph.get(componentPath);
    const templatePath = cluster?.templatePath;
    const { publicMembers, signalMembers } =
      await this.readComponentMembers(componentPath);
    const effectiveTemplate = await this.loadEffectiveTemplate(
      loadedTemplate,
      templatePath
    );
    const templateReferences = effectiveTemplate
      ? this.safeExtractTemplateReferences(effectiveTemplate)
      : undefined;

    return {
      componentPath,
      templatePath,
      stylePaths: cluster?.stylePaths ?? [],
      specPath: cluster?.specPath,
      publicMembers,
      signalMembers,
      templateReferences,
    };
  }

  private async readComponentMembers(componentPath: string): Promise<{
    readonly publicMembers?: ReadonlySet<string>;
    readonly signalMembers?: ReadonlySet<string>;
  }> {
    try {
      const tsSourceFile = await this.getComponentSourceFile(componentPath);
      if (!tsSourceFile) return {};
      return {
        publicMembers: extractPublicMembers(tsSourceFile),
        signalMembers: extractSignalMembers(tsSourceFile),
      };
    } catch (error) {
      debug(
        'engine',
        `Could not read component members for ${componentPath}: ${describeError(error)}`
      );
      return {};
    }
  }

  private async loadEffectiveTemplate(
    loadedTemplate: TemplateAst | undefined,
    templatePath: string | undefined
  ): Promise<TemplateAst | undefined> {
    if (loadedTemplate || !templatePath) return loadedTemplate;
    try {
      return await this.context.getTemplate(templatePath);
    } catch (error) {
      debug(
        'engine',
        `Could not load template ${templatePath}: ${describeError(error)}`
      );
      return undefined;
    }
  }

  private safeExtractTemplateReferences(
    template: TemplateAst
  ): ReadonlySet<string> | undefined {
    try {
      return extractTemplateReferences(template);
    } catch (error) {
      debug(
        'engine',
        `Could not extract template references: ${describeError(error)}`
      );
      return undefined;
    }
  }

  private async getComponentSourceFile(
    componentPath: string
  ): Promise<ts.SourceFile | undefined> {
    const existing = this.context.getTsSourceFile?.(componentPath);
    if (existing) return existing;

    const source = await this.context.readFile(componentPath);
    return ts.createSourceFile(
      componentPath,
      source,
      ts.ScriptTarget.Latest,
      true
    );
  }
}
