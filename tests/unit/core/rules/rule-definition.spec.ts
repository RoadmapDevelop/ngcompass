/**
 * @fileoverview Unit tests for native RuleDefinition, capability reader,
 * diagnostic construction, and single-pass dispatch (ARC-06 / ARC-30).
 */
import { describe, expect, it } from 'vitest';
import {
  Locator,
  SOURCE_TEXT_CAPABILITY,
  buildDiagnosticFromReport,
  createCapabilityReader,
  defineRule,
  optionalCapability,
  requireCapability,
  runRuleDefinitionOnNodes,
} from '../../../../packages/common/src/index.js';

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

    expect(calls).toEqual([
      'file:src/app/test.ts',
      'node:safe',
      'node:eval',
      'complete',
    ]);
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

  it('supports typed capability reading and deterministic diagnostic construction', () => {
    const reader = createCapabilityReader(new Map());
    expect(reader.has(SOURCE_TEXT_CAPABILITY)).toBe(false);
    expect(reader.get(SOURCE_TEXT_CAPABILITY)).toBeUndefined();
    expect(() => reader.require(SOURCE_TEXT_CAPABILITY)).toThrow(
      /Required capability/
    );

    const opt = optionalCapability(SOURCE_TEXT_CAPABILITY);
    expect(opt.optional).toBe(true);

    const sampleRule = defineRule({
      id: 'sample-rule',
      meta: {
        id: 'sample-rule',
        description: 'Sample',
        category: 'correctness',
        defaultSeverity: 'warn',
        tags: [],
        analysisKind: 'syntax',
        recommendation: 'Fix it.',
      },
      requirements: { capabilities: [] },
      create: () => ({}),
    });

    const diag = buildDiagnosticFromReport(sampleRule, 'warn', {
      message: 'Sample violation',
      location: { file: 'src/a.ts', line: 4, column: 2 },
    });
    expect(diag.ruleId).toBe('sample-rule');
    expect(diag.severity).toBe('warn');
    expect(diag.suggestion).toBe('Fix it.');
    expect(diag.fingerprint).toMatch(/^[0-9a-f]{16}$/);
  });
});
