import type { ConfigIssue } from '../../../../core/index.js';
import { MESSAGES } from '../messages.js';
import type {
  ConfigBlockValidation,
  ValidationContext,
} from '../../models/index.js';
import type { ValidatedConfig } from '../../validation/schema.js';
import { validateConfigBlock } from './base.js';

interface CycleDetectionState {
  readonly profiles: Record<string, unknown>;
  readonly visited: Set<string>;
  readonly issues: ConfigIssue[];
}

function readExtends(profile: unknown): string | undefined {
  if (!profile || typeof profile !== 'object') return undefined;
  const value = (profile as { extends?: unknown }).extends;
  return typeof value === 'string' ? value : undefined;
}

function markVisited(visited: Set<string>, chain: readonly string[]): void {
  for (const name of chain) visited.add(name);
}

function detectCycleFrom(start: string, state: CycleDetectionState): void {
  const chain: string[] = [];
  let current: string | undefined = start;

  while (current !== undefined) {
    if (state.visited.has(current)) return;
    if (chain.includes(current)) {
      state.issues.push({
        ...MESSAGES.PROFILE_CIRCULAR_INHERITANCE([...chain, current]),
        path: ['profiles', chain[0], 'extends'],
      });
      markVisited(state.visited, chain);
      return;
    }

    chain.push(current);
    current = readExtends(state.profiles[current]);
  }

  markVisited(state.visited, chain);
}

export function validateProfiles(
  config: ValidatedConfig,
  context: ValidationContext
): ConfigBlockValidation {
  const issues: ConfigIssue[] = [];

  if (!config.profiles || typeof config.profiles !== 'object') {
    return { issues };
  }

  const profiles = config.profiles;
  const profileNames = Object.keys(profiles);

  if (profileNames.length === 0) {
    issues.push({ ...MESSAGES.PROFILE_EMPTY, path: ['profiles'] });
    return { issues };
  }

  for (const [profileName, profile] of Object.entries(profiles)) {
    if (!profile || typeof profile !== 'object') continue;
    const { issues: blockIssues } = validateConfigBlock(profile, context, [
      'profiles',
      profileName,
    ]);
    issues.push(...blockIssues);
  }

  const state: CycleDetectionState = {
    profiles: profiles as Record<string, unknown>,
    visited: new Set<string>(),
    issues,
  };
  for (const name of profileNames) {
    detectCycleFrom(name, state);
  }

  return { issues };
}
