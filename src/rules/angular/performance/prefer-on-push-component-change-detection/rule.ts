import {
  ChangeDetectionStrategy,
  type AngularClassNode,
  type MetadataValue,
} from '../../../../languages/index.js';
import {
  ANGULAR_PROJECT_CAPABILITY,
} from '../../../../frameworks/angular/index.js';
import {
  SOURCE_TEXT_CAPABILITY,
  TYPESCRIPT_AST_CAPABILITY,
  defineRule,
  requireCapability,
  type ProjectContext,
  type RuleDefinition,
} from '../../../../core/index.js';

const RULE_ID = 'prefer-on-push-component-change-detection';

const CODE_EXAMPLE = `// Before:
@Component({ selector: 'app-foo', template: '...' })
export class FooComponent { }

// After:
@Component({
  selector: 'app-foo',
  template: '...',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FooComponent { }`;

interface DeclaringModuleContext {
  readonly moduleName: string;
  readonly siblingDeclarationCount: number;
}

function isReportableChangeDetection(
  changeDetection: MetadataValue<ChangeDetectionStrategy>
): boolean {
  if (changeDetection.kind === 'non-literal') return false;
  if (changeDetection.kind === 'literal') {
    return changeDetection.value !== ChangeDetectionStrategy.OnPush;
  }
  return true;
}

function normalizeFilePath(filePath: string): string {
  return filePath.replace(/\\/g, '/');
}

function getModuleNameFromFilePath(moduleFilePath: string): string {
  const normalized = normalizeFilePath(moduleFilePath);
  const fileName = normalized.split('/').pop() ?? moduleFilePath;
  return fileName.replace(/\.ts$/, '');
}

function getDeclaringModuleContext(
  classNode: AngularClassNode,
  filePath: string,
  projectContext: ProjectContext | undefined
): DeclaringModuleContext | null {
  if (!projectContext) return null;
  const componentName = classNode.metadata.className;
  if (!componentName) return null;

  const currentFilePath = normalizeFilePath(filePath);
  const { ngModuleMap, classToFile } = projectContext;

  for (const [moduleFile, moduleInfo] of ngModuleMap) {
    if (moduleInfo.isStandalone || !moduleInfo.declarations.has(componentName)) {
      continue;
    }
    const declaredFile = classToFile.get(componentName);
    if (declaredFile && normalizeFilePath(declaredFile) !== currentFilePath) {
      continue;
    }
    return {
      moduleName: getModuleNameFromFilePath(moduleFile),
      siblingDeclarationCount: Math.max(0, moduleInfo.declarations.size - 1),
    };
  }
  return null;
}

function buildFailureMessage(
  componentName: string,
  moduleContext: DeclaringModuleContext | null
): string {
  const base = `Component '${componentName}' uses default change detection, which can re-render more often than needed.`;
  if (!moduleContext) return base;
  const { moduleName, siblingDeclarationCount } = moduleContext;
  if (siblingDeclarationCount === 0) {
    return `${base} It is declared in '${moduleName}'.`;
  }
  const plural = siblingDeclarationCount === 1 ? '' : 's';
  return `${base} It is declared in '${moduleName}' alongside ${siblingDeclarationCount} other declaration${plural}.`;
}

export const preferOnPushRule: RuleDefinition<
  Readonly<Record<string, unknown>>,
  AngularClassNode
> = defineRule<Readonly<Record<string, unknown>>, AngularClassNode>({
  id: RULE_ID,
  meta: {
    id: RULE_ID,
    description:
      'Require ChangeDetectionStrategy.OnPush on Angular components to avoid unnecessary re-renders.',
    category: 'performance',
    defaultSeverity: 'error',
    tags: ['angular', 'performance', 'change-detection', 'zoneless'],
    presets: ['recommended', 'strict', 'performance', 'zoneless', 'all'],
    analysisKind: 'project',
    recommendation:
      'Add `changeDetection: ChangeDetectionStrategy.OnPush` to the component metadata.',
    codeExample: CODE_EXAMPLE,
  },
  requirements: {
    capabilities: [
      requireCapability(SOURCE_TEXT_CAPABILITY),
      requireCapability(TYPESCRIPT_AST_CAPABILITY),
      requireCapability(ANGULAR_PROJECT_CAPABILITY),
    ],
    streamTypes: ['AngularClass'],
  },
  create(context) {
    const source = context.capabilities.require(SOURCE_TEXT_CAPABILITY);
    const projectArtifact = context.capabilities.get(ANGULAR_PROJECT_CAPABILITY);

    return {
      streamType: 'AngularClass',
      onNode(classNode: AngularClassNode): void {
        const { metadata } = classNode;
        if (
          metadata.type !== 'Component' ||
          !isReportableChangeDetection(metadata.changeDetection)
        ) {
          return;
        }

        const { line, column } = source.locator.location(
          metadata.decoratorStart
        );
        const componentName = metadata.className ?? 'AnonymousComponent';
        const moduleContext = getDeclaringModuleContext(
          classNode,
          context.filePath,
          projectArtifact?.projectContext
        );

        context.report({
          message: buildFailureMessage(componentName, moduleContext),
          location: { file: context.filePath, line, column },
          severity: 'error',
        });
      },
    };
  },
});
