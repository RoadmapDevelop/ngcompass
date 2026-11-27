/**
 * @fileoverview Integration tests for ARC-10 explicit CLI composition root (createNgCompass).
 */
import { describe, expect, it, vi } from 'vitest';
import {
  createNgCompass,
  type ReporterFactory,
} from '../../../packages/cli/src/index.js';
import {
  defineCapability,
  defineRule,
  type FrameworkAdapter,
} from '../../../packages/common/src/index.js';
import type { Reporter } from '../../../packages/reporters/src/index.js';

describe('ARC-10 Explicit CLI Composition Root (createNgCompass)', () => {
  it('wires angularAdapter, core+Angular capabilities, and built-in reporters by default', async () => {
    const initSpy = vi.fn();
    const app = createNgCompass({ initializeBuiltinRules: initSpy });

    try {
      expect(app.frameworks.map((f) => f.id)).toEqual(['angular']);
      expect(app.getFramework('angular')).toBeDefined();
      expect(app.getFramework('angular')?.rules).toHaveLength(45);
      expect(app.capabilities.has('source.text')).toBe(true);
      expect(app.capabilities.has('angular.template.ast')).toBe(true);
      expect(app.capabilities.has('angular.type-checker')).toBe(true);

      const jsonReporter = app.createReporter('json');
      expect(jsonReporter).toBeDefined();

      // initializeRules is idempotent
      app.initializeRules();
      app.initializeRules();
      expect(initSpy).toHaveBeenCalledTimes(1);
    } finally {
      await app.dispose();
    }
  });

  it('supports programmatic instantiation with custom adapter, rule, and reporter without touching CLI args', async () => {
    const customCapability = defineCapability<{ readonly ok: boolean }>(
      'custom.demo.fact',
      '1.0.0'
    );
    const customAdapter: FrameworkAdapter<unknown> = {
      id: 'custom-demo',
      displayName: 'Custom Demo',
      capabilities: [customCapability],
      detect: () => ({
        adapterId: 'custom-demo',
        detected: true,
        confidence: 'high',
        projects: [],
      }),
      loadProject: () => ({}),
      createArtifactProviders: () => [],
    };
    const customRule = defineRule({
      id: 'custom-demo-rule',
      meta: {
        id: 'custom-demo-rule',
        description: 'Demo rule',
        category: 'correctness',
        defaultSeverity: 'warn',
        tags: ['demo'],
        analysisKind: 'syntax',
      },
      requirements: { capabilities: [] },
      create: () => ({}),
    });

    const fakeReporter = { step: vi.fn() } as unknown as Reporter;
    const customReporterFactory: ReporterFactory = vi.fn(() => fakeReporter);

    const app = createNgCompass({
      frameworks: [customAdapter],
      customRules: [customRule],
      createReporter: customReporterFactory,
      initializeBuiltinRules: () => undefined,
    });

    try {
      expect(app.frameworks.map((f) => f.id)).toEqual(['custom-demo']);
      expect(app.getFramework('angular')).toBeUndefined();
      expect(app.capabilities.has('custom.demo.fact')).toBe(true);
      expect(app.capabilities.has('angular.template.ast')).toBe(false);
      expect(app.customRules.map((r) => r.id)).toEqual(['custom-demo-rule']);
      expect(app.createReporter('console')).toBe(fakeReporter);
      expect(customReporterFactory).toHaveBeenCalledWith('console', undefined);
    } finally {
      await app.dispose();
    }
  });
});
