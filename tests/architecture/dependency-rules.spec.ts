/**
 * @fileoverview Automated dependency-cycle and forbidden-import CI gates for ARC-03.
 *
 * Enforces the Allowed Dependency Matrix in docs/initiative/redesign/folder-structure.md
 * with an explicit shrinking allowlist in legacy-exceptions.json for known pre-redesign leaks.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  PACKAGE_BOUNDARY_RULES,
  isForbiddenSpecifier,
} from './boundary-matrix.js';
import {
  collectProductionSourceFiles,
  loadLegacyExceptions,
  loadWorkspacePackageManifests,
  toPosixPath,
  type SourceFileRecord,
} from './source-scanner.js';

function findCycles(
  graph: ReadonlyMap<string, readonly string[]>
): readonly string[] {
  const visited = new Set<string>();
  const inStack = new Set<string>();
  const stack: string[] = [];
  const cycles: string[] = [];

  const dfs = (node: string): void => {
    visited.add(node);
    inStack.add(node);
    stack.push(node);

    for (const neighbor of graph.get(node) ?? []) {
      if (!graph.has(neighbor)) continue;
      if (inStack.has(neighbor)) {
        const start = stack.indexOf(neighbor);
        cycles.push([...stack.slice(start), neighbor].join(' -> '));
      } else if (!visited.has(neighbor)) {
        dfs(neighbor);
      }
    }

    stack.pop();
    inStack.delete(node);
  };

  for (const node of graph.keys()) {
    if (!visited.has(node)) dfs(node);
  }
  return cycles;
}

function resolveRelativeImport(
  fromFile: SourceFileRecord,
  specifier: string,
  knownFiles: ReadonlySet<string>
): string | undefined {
  if (!specifier.startsWith('.')) return undefined;
  const baseDir = path.posix.dirname(fromFile.relativePath);
  const rawTarget = toPosixPath(
    path.posix.normalize(path.posix.join(baseDir, specifier))
  );
  const stripped = rawTarget.replace(/\.(js|mjs|cjs|ts)$/, '');
  const candidates = [rawTarget, `${stripped}.ts`, `${stripped}/index.ts`];
  return candidates.find((candidate) => knownFiles.has(candidate));
}

describe('ARC-03 Dependency & Boundary Gates', () => {
  const sourceFiles = collectProductionSourceFiles();
  const manifests = loadWorkspacePackageManifests();
  const exceptions = loadLegacyExceptions();

  it('has zero circular dependencies across workspace packages', () => {
    const graph = new Map<string, readonly string[]>(
      manifests.map((m) => [m.packageName, m.workspaceDependencies])
    );
    expect(findCycles(graph)).toEqual([]);
  });

  it('blocks new circular TypeScript imports within packages and shrinks legacy cycles', () => {
    const knownFiles = new Set(sourceFiles.map((f) => f.relativePath));
    const graph = new Map<string, string[]>();

    for (const file of sourceFiles) {
      const targets: string[] = [];
      for (const ref of file.imports) {
        const resolved = resolveRelativeImport(file, ref.specifier, knownFiles);
        if (resolved) targets.push(resolved);
      }
      graph.set(file.relativePath, targets);
    }

    const allowedCycles = new Set(exceptions.legacyCycles.map((e) => e.cycle));
    const found = findCycles(graph);
    const foundSet = new Set(found);
    const violations: string[] = [];

    for (const cycle of found) {
      if (!allowedCycles.has(cycle)) {
        violations.push(`New circular import detected: ${cycle}`);
      }
    }
    for (const entry of exceptions.legacyCycles) {
      if (!foundSet.has(entry.cycle)) {
        violations.push(
          `Stale legacyCycles entry "${entry.cycle}"; remove it from legacy-exceptions.json (${entry.targetTicket}).`
        );
      }
    }

    expect(violations).toEqual([]);
  });

  it('forbids cross-package deep imports into internal src/ or dist/ paths', () => {
    const violations: string[] = [];
    for (const file of sourceFiles) {
      for (const ref of file.imports) {
        if (
          /^@ngcompass\/[^/]+\/(src|dist)\//.test(ref.specifier) ||
          (ref.specifier.startsWith('..') &&
            ref.specifier.includes('/packages/'))
        ) {
          violations.push(
            `${file.relativePath} deep-imports "${ref.specifier}"; import only package public entry points.`
          );
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('enforces the Allowed Dependency Matrix and keeps legacy boundary leaks shrinking', () => {
    const allowlist = new Map(
      exceptions.forbiddenImports.map((entry) => [
        `${entry.file}|${entry.specifier}`,
        entry,
      ])
    );
    const matchedAllowlist = new Set<string>();
    const violations: string[] = [];

    for (const file of sourceFiles) {
      const rule = PACKAGE_BOUNDARY_RULES[file.packageName];
      if (!rule) continue;

      for (const ref of file.imports) {
        if (!isForbiddenSpecifier(rule, ref.specifier)) continue;
        const key = `${file.relativePath}|${ref.specifier}`;
        if (allowlist.has(key)) {
          matchedAllowlist.add(key);
        } else {
          violations.push(
            `${file.relativePath} (${file.packageName}) has forbidden import "${ref.specifier}".`
          );
        }
      }
    }

    for (const [key, entry] of allowlist) {
      if (!matchedAllowlist.has(key)) {
        violations.push(
          `Stale forbiddenImports entry (${entry.file} -> ${entry.specifier}); remove it from legacy-exceptions.json (${entry.targetTicket}).`
        );
      }
    }

    expect(violations).toEqual([]);
  });

  it('permanently bans static or dynamic @ngcompass/rules string references inside engine (ARC-11)', () => {
    const violations: string[] = [];
    for (const file of sourceFiles) {
      if (file.packageName !== 'engine') continue;
      const content = readFileSync(file.absolutePath, 'utf8');
      if (content.includes('@ngcompass/rules')) {
        violations.push(
          `${file.relativePath} references "@ngcompass/rules"; engine must stay decoupled from built-in rules.`
        );
      }
    }
    expect(violations).toEqual([]);
  });

  it('permanently bans getGlobalRegistry global singleton across production source (ARC-13)', () => {
    const violations: string[] = [];
    for (const file of sourceFiles) {
      const content = readFileSync(file.absolutePath, 'utf8');
      if (/\bgetGlobalRegistry\b/.test(content)) {
        violations.push(
          `${file.relativePath} references getGlobalRegistry; inject RuleRegistry explicitly.`
        );
      }
    }
    expect(violations).toEqual([]);
  });

  it('permanently bans configureRuleExecutor global singleton across production source (ARC-14)', () => {
    const violations: string[] = [];
    for (const file of sourceFiles) {
      const content = readFileSync(file.absolutePath, 'utf8');
      if (/\bconfigureRuleExecutor\b/.test(content)) {
        violations.push(
          `${file.relativePath} references configureRuleExecutor; inject RuleExecutor explicitly.`
        );
      }
    }
    expect(violations).toEqual([]);
  });
});
