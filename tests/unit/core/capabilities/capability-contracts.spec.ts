/**
 * @fileoverview Unit tests for ARC-05 CapabilityToken, core language tokens, and CapabilityRegistry.
 */
import { describe, expect, it } from 'vitest';
import {
  CORE_CAPABILITIES,
  SOURCE_TEXT_CAPABILITY,
  STYLE_AST_CAPABILITY,
  TYPESCRIPT_AST_CAPABILITY,
  createCapabilityRegistry,
  defineCapability,
  optionalCapability,
  requireCapability,
  serializeCapabilityKey,
  type CapabilityValueOf,
} from '../../../../packages/common/src/index.js';

describe('ARC-05 CapabilityToken Contracts', () => {
  it('defines frozen typed capability tokens with serializable id and version', () => {
    const token = defineCapability<{ readonly nodes: number }>(
      'custom.syntax.graph',
      '2.1.0',
      'Custom syntax graph artifact.'
    );

    expect(Object.isFrozen(token)).toBe(true);
    expect(token.id).toBe('custom.syntax.graph');
    expect(token.version).toBe('2.1.0');
    expect(token.description).toBe('Custom syntax graph artifact.');
    expect(serializeCapabilityKey(token)).toBe('custom.syntax.graph@2.1.0');

    // Compile-time type preservation check
    const sampleValue: CapabilityValueOf<typeof token> = { nodes: 42 };
    expect(sampleValue.nodes).toBe(42);
  });

  it('rejects non-namespaced ids and empty versions', () => {
    expect(() => defineCapability('invalid', '1.0.0')).toThrow(/Invalid capability id/);
    expect(() => defineCapability('Upper.Case', '1.0.0')).toThrow(/Invalid capability id/);
    expect(() => defineCapability('source.text', '   ')).toThrow(/Invalid capability version/);
  });

  it('distinguishes mandatory and optional capability requirements', () => {
    const mandatory = requireCapability(SOURCE_TEXT_CAPABILITY);
    const optional = optionalCapability(STYLE_AST_CAPABILITY);

    expect(mandatory.token).toBe(SOURCE_TEXT_CAPABILITY);
    expect(mandatory.optional).toBe(false);
    expect(optional.token).toBe(STYLE_AST_CAPABILITY);
    expect(optional.optional).toBe(true);
  });

  it('exposes only framework-neutral core language capabilities', () => {
    const ids = CORE_CAPABILITIES.map((c) => c.id);
    expect(ids).toEqual(['source.text', 'typescript.ast', 'style.ast']);
    expect(ids.some((id) => id.startsWith('angular.'))).toBe(false);
  });
});

describe('ARC-05 Instance-Based CapabilityRegistry', () => {
  it('isolates independent registry instances with zero global state', () => {
    const regA = createCapabilityRegistry([SOURCE_TEXT_CAPABILITY]);
    const regB = createCapabilityRegistry([TYPESCRIPT_AST_CAPABILITY]);

    expect(regA.has('source.text')).toBe(true);
    expect(regA.has('typescript.ast')).toBe(false);
    expect(regB.has('typescript.ast')).toBe(true);
    expect(regB.has('source.text')).toBe(false);
  });

  it('rejects duplicate capability ids and detects version mismatches', () => {
    const registry = createCapabilityRegistry(CORE_CAPABILITIES);
    const duplicate = defineCapability('source.text', '2.0.0');

    expect(() => registry.register(duplicate)).toThrow(/already registered/);
    expect(() => registry.assertRegistered(duplicate)).toThrow(/version mismatch/);

    const unknown = defineCapability('custom.missing', '1.0.0');
    expect(() => registry.assertRegistered(unknown)).toThrow(/not registered/);

    expect(registry.assertRegistered(SOURCE_TEXT_CAPABILITY)).toBe(
      SOURCE_TEXT_CAPABILITY
    );
    expect(registry.listKeys()).toEqual([
      'source.text@1.0.0',
      'style.ast@1.0.0',
      'typescript.ast@1.0.0',
    ]);
  });
});
