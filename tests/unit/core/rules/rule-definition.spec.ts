/**
 * @fileoverview Unit tests for ARC-06 RuleDefinition, single-pass runner,
 * and bidirectional legacy rule compatibility shim across syntax, template,
 * style, and type-aware rule shapes.
 */
import { describe, expect, it } from 'vitest';
import {
  LEGACY_RULE_CONTEXT_CAPABILITY,
  Locator,
  SOURCE_TEXT_CAPABILITY,
  STYLE_AST_CAPABILITY,
  TYPESCRIPT_AST_CAPABILITY,
  adaptRuleDefinitionToLegacyHandler,
  defineRule,
  diagnosticToRuleFailure,
  requireCapability,
  runRuleDefinitionOnNodes,
  wrapLegacyRule,
  type LegacyRuleHandlerShape,
  type RuleContext,
  type RuleFailure,
} from '../../../../packages/common/src/index.js';

function makeLegacyContext(
  filePath: string,
  fileContent: string,
  options?: Readonly<Record<string, unknown>>
): RuleContext {
  return {
    filePath,
    fileContent,
    locator: new Locator(fileContent),
    ...(options ? { options } : {}),
  };
}

describe('ARC-06 Native RuleDefinition & Single-Pass Dispatch', () => {
  it('validates id alignment in defineRule', () => {
    expect(() =>
      defineRule({
        id: 'rule-a',
        meta: {
          id: 'rule-b',
          description: 'Mismatched id',
          category: 'correctness',
          defaultSeverity: 'error',
          tags: [],
          analysisKind: 'syntax',
        },
        requirements: { capabilities: [] },
        create: () => ({}),
      })
    ).toThrow(/does not match meta.id/);
  });

  it('executes single-pass onFile/onNode/onComplete and produces deterministic Diagnostics', () => {
    interface SimpleNode {
      readonly name: string;
      readonly line: number;
    }

    const calls: string[] = [];
    const rule = defineRule<{ readonly forbidden: string }, SimpleNode>({
      id: 'no-forbidden-call',
      meta: {
        id: 'no-forbidden-call',
        description: 'Disallow configured call name.',
        category: 'correctness',
        defaultSeverity: 'error',
        tags: ['correctness'],
        analysisKind: 'syntax',
        recommendation: 'Use the safe alternative.',
      },
      requirements: {
        capabilities: [requireCapability(SOURCE_TEXT_CAPABILITY)],
        streamTypes: ['CallExpression'],
      },
      defaultOptions: { forbidden: 'eval' },
      create(ctx) {
        const source = ctx.capabilities.require(SOURCE_TEXT_CAPABILITY);
        return {
          streamType: 'CallExpression',
          onFile() {
            calls.push(`file:${source.filePath}`);
          },
          onNode(node) {
            calls.push(`node:${node.name}`);
            if (node.name === ctx.options.forbidden) {
              ctx.report({
                message: `Forbidden call "${node.name}".`,
                location: { file: ctx.filePath, line: node.line, column: 3 },
              });
            }
          },
          onComplete() {
            calls.push('complete');
          },
        };
      },
    });

    const artifacts = new Map<string, unknown>([
      [
        SOURCE_TEXT_CAPABILITY.id,
        {
          filePath: 'src/app/test.ts',
          content: 'eval("x");',
          locator: new Locator('eval("x");'),
        },
      ],
    ]);

    const diagnostics = runRuleDefinitionOnNodes(rule, {
      filePath: 'src/app/test.ts',
      artifacts,
      nodes: [
        { name: 'safe', line: 1 },
        { name: 'eval', line: 2 },
      ],
    });

    expect(calls).toEqual(['file:src/app/test.ts', 'node:safe', 'node:eval', 'complete']);
    expect(diagnostics).toHaveLength(1);
    expect(diagnostics[0]).toMatchObject({
      ruleId: 'no-forbidden-call',
      severity: 'error',
      category: 'correctness',
      suggestion: 'Use the safe alternative.',
      location: { file: 'src/app/test.ts', line: 2, column: 3 },
    });
    expect(diagnostics[0]?.fingerprint).toMatch(/^[0-9a-f]{16}$/);
  });
});

describe('ARC-06 Legacy Rule Compatibility Shim', () => {
  it('wraps legacy syntax, template, style, and type-aware handlers with exact diagnostic parity', () => {
    const cases: ReadonlyArray<{
      readonly label: string;
      readonly handler: LegacyRuleHandlerShape<{ readonly line: number }>;
      readonly expectedKind: string;
      readonly expectedCapabilityIds: readonly string[];
    }> = [
      {
        label: 'syntax',
        handler: {
          name: 'legacy-syntax-rule',
          streamType: 'CallExpression',
          meta: {
            name: 'legacy-syntax-rule',
            description: 'Syntax check',
            category: 'ssr',
            dependencyType: 'standalone',
            requires: { tsAst: true },
          },
          handle(node, ctx): RuleFailure {
            const prefix = String(ctx.options?.prefix ?? 'ERR');
            return {
              filePath: ctx.filePath,
              message: `${prefix}: Avoid document access.`,
              line: node.line,
              column: 4,
              severity: 'warn',
              ruleName: 'legacy-syntax-rule',
              fix: 'Use isPlatformBrowser()',
            };
          },
        },
        expectedKind: 'syntax',
        expectedCapabilityIds: [
          SOURCE_TEXT_CAPABILITY.id,
          LEGACY_RULE_CONTEXT_CAPABILITY.id,
          TYPESCRIPT_AST_CAPABILITY.id,
        ],
      },
      {
        label: 'template',
        handler: {
          name: 'legacy-template-rule',
          streamType: 'TemplateExpression',
          meta: {
            name: 'legacy-template-rule',
            description: 'Template check',
            category: 'performance',
            dependencyType: 'component',
            requires: { htmlAst: true },
          },
          handle(node, ctx): RuleFailure {
            return {
              filePath: ctx.filePath,
              message: 'Avoid method call in template.',
              line: node.line,
              column: 8,
              severity: 'error',
              ruleName: 'legacy-template-rule',
            };
          },
        },
        expectedKind: 'template',
        expectedCapabilityIds: [
          SOURCE_TEXT_CAPABILITY.id,
          LEGACY_RULE_CONTEXT_CAPABILITY.id,
        ],
      },
      {
        label: 'style',
        handler: {
          name: 'legacy-style-rule',
          streamType: 'AngularClass',
          meta: {
            name: 'legacy-style-rule',
            description: 'Style check',
            category: 'best-practice',
            dependencyType: 'styles',
            requires: { cssAst: true },
          },
          handle(node, ctx): RuleFailure {
            return {
              filePath: ctx.filePath,
              message: 'Avoid ::ng-deep.',
              line: node.line,
              column: 1,
              severity: 'warn',
              ruleName: 'legacy-style-rule',
            };
          },
        },
        expectedKind: 'style',
        expectedCapabilityIds: [
          SOURCE_TEXT_CAPABILITY.id,
          LEGACY_RULE_CONTEXT_CAPABILITY.id,
          STYLE_AST_CAPABILITY.id,
        ],
      },
      {
        label: 'type-aware',
        handler: {
          name: 'legacy-type-aware-rule',
          streamType: 'CallExpression',
          meta: {
            name: 'legacy-type-aware-rule',
            description: 'Type-aware check',
            category: 'reactivity',
            dependencyType: 'standalone',
            requires: { tsAst: true, typeChecker: true },
            minAngularVersion: '16.0.0',
          },
          handle(node, ctx): RuleFailure {
            return {
              filePath: ctx.filePath,
              message: 'Unsubscribed observable.',
              line: node.line,
              column: 5,
              severity: 'error',
              ruleName: 'legacy-type-aware-rule',
            };
          },
        },
        expectedKind: 'type-aware',
        expectedCapabilityIds: [
          SOURCE_TEXT_CAPABILITY.id,
          LEGACY_RULE_CONTEXT_CAPABILITY.id,
          TYPESCRIPT_AST_CAPABILITY.id,
        ],
      },
    ];

    for (const testCase of cases) {
      const wrapped = wrapLegacyRule(testCase.handler);
      expect(wrapped.id).toBe(testCase.handler.name);
      expect(wrapped.meta.analysisKind).toBe(testCase.expectedKind);
      expect(wrapped.requirements.streamTypes).toEqual([
        testCase.handler.streamType,
      ]);
      expect(
        wrapped.requirements.capabilities.map((req) => req.token.id)
      ).toEqual(testCase.expectedCapabilityIds);

      const legacyCtx = makeLegacyContext('src/app/sample.ts', 'const x = 1;', {
        prefix: 'CUSTOM',
      });
      const node = { line: 7 };
      const directResult = testCase.handler.handle(node, legacyCtx);
      const expectedFailures = Array.isArray(directResult)
        ? directResult
        : directResult
          ? [directResult]
          : [];

      const diagnostics = runRuleDefinitionOnNodes(wrapped, {
        filePath: legacyCtx.filePath,
        options: { prefix: 'CUSTOM' },
        artifacts: new Map([[LEGACY_RULE_CONTEXT_CAPABILITY.id, legacyCtx]]),
        nodes: [node],
      });

      expect(diagnostics.map(diagnosticToRuleFailure)).toEqual(expectedFailures);
    }
  });

  it('adapts a native RuleDefinition back to a legacy RuleHandler cleanly', () => {
    const nativeRule = defineRule<{ readonly maxLen: number }, { readonly text: string }>({
      id: 'native-max-length',
      meta: {
        id: 'native-max-length',
        description: 'Limit text length.',
        category: 'code-smell',
        defaultSeverity: 'warn',
        tags: ['code-smell'],
        analysisKind: 'syntax',
      },
      requirements: {
        capabilities: [requireCapability(SOURCE_TEXT_CAPABILITY)],
        streamTypes: ['CallExpression'],
      },
      defaultOptions: { maxLen: 3 },
      create(ctx) {
        return {
          streamType: 'CallExpression',
          onNode(node) {
            if (node.text.length > ctx.options.maxLen) {
              ctx.report({
                message: `Text exceeds ${ctx.options.maxLen}`,
                location: { file: ctx.filePath, line: 1, column: 1 },
              });
            }
          },
        };
      },
    });

    const legacyHandler = adaptRuleDefinitionToLegacyHandler(nativeRule);
    const ctx = makeLegacyContext('src/app/a.ts', 'hello', { maxLen: 2 });

    expect(legacyHandler.name).toBe('native-max-length');
    expect(legacyHandler.streamType).toBe('CallExpression');
    expect(legacyHandler.handle({ text: 'ok' }, ctx)).toBeNull();
    expect(legacyHandler.handle({ text: 'long' }, ctx)).toEqual([
      {
        filePath: 'src/app/a.ts',
        message: 'Text exceeds 2',
        line: 1,
        column: 1,
        severity: 'warn',
        ruleName: 'native-max-length',
      },
    ]);
  });
});
