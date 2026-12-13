import { describe, expect, it } from 'vitest';
import { ANGULAR_TEMPLATE_AST_CAPABILITY } from '../../../src/frameworks/angular/index.js';
import {
  parseHtml,
  parseTs,
  type CallExpression,
  type TemplateAttributeNode,
} from '../../../src/languages/index.js';
import {
  InfrastructureErrorCollector,
  Locator,
  SOURCE_TEXT_CAPABILITY,
  TYPESCRIPT_AST_CAPABILITY,
  defineRule,
  requireCapability,
  type RuleContext,
  type TemplateAst,
} from '../../../src/core/index.js';
import {
  buildArtifactsFromRuleContext,
  runSinglePassDefinitions,
} from '../../../src/analysis/index.js';

describe('native single-pass RuleDefinition executor (ARC-26)', () => {
  it('instantiates each RuleVisitor once per file and dispatches TS streams in a single pass', () => {
    let createCount = 0;
    let completeCount = 0;

    const callCounterRule = defineRule<Readonly<Record<string, unknown>>, CallExpression>({
      id: 'test-no-foo-call',
      meta: {
        id: 'test-no-foo-call',
        description: 'Disallow foo() calls',
        category: 'correctness',
        defaultSeverity: 'error',
        tags: ['test'],
        analysisKind: 'syntax',
        recommendation: 'Avoid calling foo().',
      },
      requirements: {
        capabilities: [
          requireCapability(SOURCE_TEXT_CAPABILITY),
          requireCapability(TYPESCRIPT_AST_CAPABILITY),
        ],
        streamTypes: ['CallExpression'],
      },
      create(context) {
        createCount++;
        const source = context.capabilities.require(SOURCE_TEXT_CAPABILITY);
        return {
          streamType: 'CallExpression',
          onNode(node) {
            if (node.callee.type === 'Identifier' && node.callee.name === 'foo') {
              const { line, column } = source.locator.location(node.start);
              context.report({
                message: 'Avoid foo()',
                location: { file: context.filePath, line, column },
              });
            }
          },
          onComplete() {
            completeCount++;
          },
        };
      },
    });

    const source = `foo();\nbar();\nfoo();\n`;
    const filePath = '/workspace/src/app.ts';
    const { program } = parseTs(source, filePath);
    const ctx: RuleContext = {
      filePath,
      fileContent: source,
      locator: new Locator(source),
      program,
    };

    const output = runSinglePassDefinitions([callCounterRule], ctx);

    expect(createCount).toBe(1);
    expect(completeCount).toBe(1);
    expect(output.diagnostics).toHaveLength(2);
    expect(output.diagnostics.map((d) => d.location.line)).toEqual([1, 3]);
    expect(output.results).toHaveLength(1);
    expect(output.results[0]!.failures).toHaveLength(2);
    expect(output.results[0]!.failures[0]!.fix).toBe('Avoid calling foo().');
  });

  it('dispatches Angular template streams using external template filePath and locator when present', () => {
    const templateRule = defineRule<Readonly<Record<string, unknown>>, TemplateAttributeNode>({
      id: 'test-no-ngif',
      meta: {
        id: 'test-no-ngif',
        description: 'Disallow *ngIf',
        category: 'template',
        defaultSeverity: 'warn',
        tags: ['template'],
        analysisKind: 'template',
        recommendation: 'Use @if instead.',
      },
      requirements: {
        capabilities: [
          requireCapability(SOURCE_TEXT_CAPABILITY),
          requireCapability(ANGULAR_TEMPLATE_AST_CAPABILITY),
        ],
        streamTypes: ['TemplateAttribute'],
      },
      create(context) {
        const source = context.capabilities.require(SOURCE_TEXT_CAPABILITY);
        return {
          streamType: 'TemplateAttribute',
          onNode(node) {
            if (node.name === '*ngIf') {
              const { line, column } = source.locator.location(node.sourceSpan.start);
              context.report({
                message: 'Found *ngIf',
                location: { file: context.filePath, line, column },
              });
            }
          },
        };
      },
    });

    const tsSource = `export class DemoComponent {}`;
    const htmlSource = `\n<div *ngIf="visible">Hi</div>`;
    const tsPath = '/workspace/src/demo.component.ts';
    const htmlPath = '/workspace/src/demo.component.html';
    const { program } = parseTs(tsSource, tsPath);
    const template = parseHtml(htmlSource) as unknown as TemplateAst;

    const ctx: RuleContext = {
      filePath: tsPath,
      fileContent: tsSource,
      locator: new Locator(tsSource),
      program,
      template,
      templateFilePath: htmlPath,
      templateFileContent: htmlSource,
      templateLocator: new Locator(htmlSource),
    };

    const output = runSinglePassDefinitions([templateRule], ctx);
    expect(output.diagnostics).toHaveLength(1);
    expect(output.diagnostics[0]!.location.file).toBe(htmlPath);
    expect(output.diagnostics[0]!.location.line).toBe(2);
  });

  it('isolates throwing rule visitors into errorCollector without breaking peer rules', () => {
    const crashingRule = defineRule({
      id: 'test-crashing-rule',
      meta: {
        id: 'test-crashing-rule',
        description: 'Throws during onFile',
        category: 'correctness',
        defaultSeverity: 'error',
        tags: ['test'],
        analysisKind: 'syntax',
      },
      requirements: {
        capabilities: [requireCapability(SOURCE_TEXT_CAPABILITY)],
      },
      create() {
        return {
          onFile() {
            throw new Error('boom');
          },
        };
      },
    });

    const healthyRule = defineRule({
      id: 'test-healthy-rule',
      meta: {
        id: 'test-healthy-rule',
        description: 'Reports once on file',
        category: 'correctness',
        defaultSeverity: 'warn',
        tags: ['test'],
        analysisKind: 'syntax',
      },
      requirements: {
        capabilities: [requireCapability(SOURCE_TEXT_CAPABILITY)],
      },
      create(context) {
        return {
          onFile() {
            context.report({
              message: 'healthy diagnostic',
              location: { file: context.filePath, line: 1, column: 1 },
            });
          },
        };
      },
    });

    const source = `const x = 1;`;
    const filePath = '/workspace/src/file.ts';
    const { program } = parseTs(source, filePath);
    const errorCollector = new InfrastructureErrorCollector();
    const ctx: RuleContext = {
      filePath,
      fileContent: source,
      locator: new Locator(source),
      program,
    };

    const output = runSinglePassDefinitions([crashingRule, healthyRule], ctx, {
      errorCollector,
    });

    expect(errorCollector.errors).toHaveLength(1);
    expect(output.diagnostics).toHaveLength(1);
    expect(output.diagnostics[0]!.ruleId).toBe('test-healthy-rule');
  });

  it('builds expected capabilities from RuleContext', () => {
    const source = `const y = 2;`;
    const filePath = '/workspace/src/y.ts';
    const { program } = parseTs(source, filePath);
    const artifacts = buildArtifactsFromRuleContext({
      filePath,
      fileContent: source,
      locator: new Locator(source),
      program,
    });

    expect(artifacts.has(SOURCE_TEXT_CAPABILITY.id)).toBe(true);
    expect(artifacts.has(TYPESCRIPT_AST_CAPABILITY.id)).toBe(true);
    expect(artifacts.has(ANGULAR_TEMPLATE_AST_CAPABILITY.id)).toBe(false);
  });
});
