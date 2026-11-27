/**
 * @fileoverview Typed namespaced CapabilityToken<T> and requirement contracts.
 *
 * Capability tokens preserve compile-time artifact types with zero runtime
 * overhead while exposing serializable id and version strings for planning
 * and cache key derivation.
 */

const CAPABILITY_ID_RE = /^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)+$/;

declare const CAPABILITY_VALUE_BRAND: unique symbol;

export interface CapabilityToken<T = unknown> {
  /** Namespaced dot-separated identifier (e.g. 'source.text', 'typescript.ast'). */
  readonly id: string;
  /** Semantic or schema version string used in cache invalidation keys. */
  readonly version: string;
  /** Optional human-readable description of the artifact produced for this token. */
  readonly description?: string;
  /** Phantom type brand preserving compile-time artifact type T. */
  readonly [CAPABILITY_VALUE_BRAND]?: T;
}

export type CapabilityValueOf<TToken> =
  TToken extends CapabilityToken<infer TValue> ? TValue : never;

export interface CapabilityRequirement<T = unknown> {
  readonly token: CapabilityToken<T>;
  readonly optional: boolean;
}

/**
 * Defines a frozen, typed namespaced capability token.
 * Validates dot-separated lowercase namespace format and non-empty version.
 */
export function defineCapability<T>(
  id: string,
  version: string,
  description?: string
): CapabilityToken<T> {
  if (!CAPABILITY_ID_RE.test(id)) {
    throw new Error(
      `Invalid capability id "${id}": expected namespaced lowercase dot-separated identifier (e.g. "source.text").`
    );
  }
  const normalizedVersion = version.trim();
  if (normalizedVersion.length === 0) {
    throw new Error(`Invalid capability version for "${id}": version must be non-empty.`);
  }

  return Object.freeze({
    id,
    version: normalizedVersion,
    ...(description !== undefined ? { description } : {}),
  }) as CapabilityToken<T>;
}

/**
 * Declares a mandatory capability requirement for a rule or provider.
 */
export function requireCapability<T>(
  token: CapabilityToken<T>
): CapabilityRequirement<T> {
  return Object.freeze({ token, optional: false });
}

/**
 * Declares an optional capability requirement that enhances analysis when available.
 */
export function optionalCapability<T>(
  token: CapabilityToken<T>
): CapabilityRequirement<T> {
  return Object.freeze({ token, optional: true });
}

/**
 * Produces a deterministic serializable key for cache keys and dependency graphs.
 */
export function serializeCapabilityKey(
  token: CapabilityToken<unknown>
): string {
  return `${token.id}@${token.version}`;
}
