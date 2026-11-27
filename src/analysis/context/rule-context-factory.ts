import {
  AngularTypeIndex,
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

    const locator = new Locator(fileContent);

    let typeChecker: import('typescript').TypeChecker | undefined;
    if (this.context.getTypeChecker) {
      typeChecker = await this.context.getTypeChecker(filePath);
    }

    let template: TemplateAst | undefined;
    let templateFilePath: string | undefined;
    let templateFileContent: string | undefined;
    let templateLocator: Locator | undefined;
    if (needsTemplate) {
      template = await this.context.getTemplate(filePath);
    }

    const project: ProjectContext | undefined =
      this.context.getProjectContext?.();
    const angularTypes: AngularTypeIndex | undefined =
      this.context.getAngularTypes?.();
    const sourceFile = this.context.getTsSourceFile?.(filePath);

    if (needsTemplate && !template && project) {
      templateFilePath = this.resolveExternalTemplatePath(filePath, project);
      if (templateFilePath) {
        template = await this.context.getTemplate(templateFilePath);
        templateFileContent = await this.context.readFile(templateFilePath);
        templateLocator = new Locator(templateFileContent);
      }
    }

    const crossRef = project
      ? await this.buildCrossRef(filePath, template, project)
      : undefined;

    return {
      filePath,
      fileContent,
      sourceFile,
      locator,
      program,
      typeChecker,
      template,
      templateFilePath,
      templateFileContent,
      templateLocator,
      options,
      project,
      crossRef,
      angularTypes,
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
    const isComponent = filePath.endsWith('.component.ts');

    const componentPath = isComponent
      ? filePath
      : project.templateToComponent.get(filePath);

    if (!componentPath) return undefined;

    const cluster = project.componentGraph.get(componentPath);

    const templatePath = cluster?.templatePath;
    const stylePaths = cluster?.stylePaths ?? [];
    const specPath = cluster?.specPath;

    let publicMembers: ReadonlySet<string> | undefined;
    let signalMembers: ReadonlySet<string> | undefined;
    try {
      const tsSourceFile = await this.getComponentSourceFile(componentPath);
      if (tsSourceFile) {
        publicMembers = extractPublicMembers(tsSourceFile);
        signalMembers = extractSignalMembers(tsSourceFile);
      }
    } catch (error) {
      debug(
        'engine',
        `Could not read component members for ${componentPath}: ${describeError(error)}`
      );
    }

    let effectiveTemplate = loadedTemplate;
    if (!effectiveTemplate && templatePath) {
      try {
        effectiveTemplate = await this.context.getTemplate(templatePath);
      } catch (error) {
        debug(
          'engine',
          `Could not load template ${templatePath}: ${describeError(error)}`
        );
      }
    }

    let templateReferences: ReadonlySet<string> | undefined;
    if (effectiveTemplate) {
      try {
        templateReferences = extractTemplateReferences(effectiveTemplate);
      } catch (error) {
        debug(
          'engine',
          `Could not extract template references: ${describeError(error)}`
        );
      }
    }

    return {
      componentPath,
      templatePath,
      stylePaths,
      specPath,
      publicMembers,
      signalMembers,
      templateReferences,
    };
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
