/**
 * @fileoverview Instance-based CapabilityRegistry (zero global state).
 */
import {
  serializeCapabilityKey,
  type CapabilityToken,
} from './capability-token.js';

export interface CapabilityRegistry {
  register<T>(token: CapabilityToken<T>): void;
  registerMany(tokens: readonly CapabilityToken<unknown>[]): void;
  has(id: string): boolean;
  get<T = unknown>(id: string): CapabilityToken<T> | undefined;
  assertRegistered<T>(token: CapabilityToken<T>): CapabilityToken<T>;
  list(): readonly CapabilityToken<unknown>[];
  listKeys(): readonly string[];
}

/**
 * Creates a fresh, isolated CapabilityRegistry instance optionally seeded with tokens.
 */
export function createCapabilityRegistry(
  initialTokens: readonly CapabilityToken<unknown>[] = []
): CapabilityRegistry {
  const tokens = new Map<string, CapabilityToken<unknown>>();

  const register = <T>(token: CapabilityToken<T>): void => {
    const existing = tokens.get(token.id);
    if (existing) {
      throw new Error(
        `Capability "${token.id}" is already registered (existing version "${existing.version}", attempted "${token.version}").`
      );
    }
    tokens.set(token.id, token);
  };

  const registerMany = (list: readonly CapabilityToken<unknown>[]): void => {
    for (const token of list) {
      register(token);
    }
  };

  const assertRegistered = <T>(
    token: CapabilityToken<T>
  ): CapabilityToken<T> => {
    const registered = tokens.get(token.id);
    if (!registered) {
      throw new Error(`Capability "${token.id}" is not registered.`);
    }
    if (registered.version !== token.version) {
      throw new Error(
        `Capability "${token.id}" version mismatch: registered "${registered.version}", expected "${token.version}".`
      );
    }
    return registered as CapabilityToken<T>;
  };

  const list = (): readonly CapabilityToken<unknown>[] =>
    [...tokens.values()].sort((a, b) => a.id.localeCompare(b.id));

  registerMany(initialTokens);

  return {
    register,
    registerMany,
    has: (id: string): boolean => tokens.has(id),
    get: <T = unknown>(id: string): CapabilityToken<T> | undefined =>
      tokens.get(id) as CapabilityToken<T> | undefined,
    assertRegistered,
    list,
    listKeys: (): readonly string[] => list().map(serializeCapabilityKey),
  };
}
