/**
 * @fileoverview Automated dependency-cycle, module-boundary, and deep-import CI gates
 * for ARC-03 / ARC-33 single-package modular monolith enforcement.
 *
 * Enforces the Allowed Dependency Matrix in docs/initiative/redesign/folder-structure.md §4.
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import {
  MODULE_BOUNDARY_RULES,
  isAllowedModuleDependency,
  isForbiddenExternalSpecifier,
} from './boundary-matrix.js';
import {
  REPO_ROOT,
  collectProductionSourceFiles,
  getModuleEntryPoint,
  loadLegacyExceptions,
  resolveModuleName,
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

describe('ARC-03 / ARC-33 Single-Package Dependency & Boundary Gates', () => {
  const sourceFiles = collectProductionSourceFiles();
  const knownFiles = new Set(sourceFiles.map((f) => f.relativePath));
  const exceptions = loadLegacyExceptions();

  it('has retired the legacy packages/ workspace directory', () => {
    expect(existsSync(path.join(REPO_ROOT, 'packages'))).toBe(false);
    expect(existsSync(path.join(REPO_ROOT, 'pnpm-workspace.yaml'))).toBe(false);
  });

  it('maintains zero legacy exceptions across all architecture guardrails', () => {
    expect(exceptions.oversizedFiles).toEqual([]);
    expect(exceptions.grabBagFiles).toEqual([]);
    expect(exceptions.forbiddenImports).toEqual([]);
    expect(exceptions.legacyCycles).toEqual([]);
  });

  it('maps every production src/ file to a declared boundary module', () => {
    const undeclared = sourceFiles
      .filter((file) => !(file.packageName in MODULE_BOUNDARY_RULES))
      .map((file) => `${file.relativePath} -> "${file.packageName}"`);
    expect(undeclared).toEqual([]);
  });

  it('has zero circular TypeScript imports across src/', () => {
    const graph = new Map<string, string[]>();
    for (const file of sourceFiles) {
      const targets: string[] = [];
      for (const ref of file.imports) {
        const resolved = resolveRelativeImport(file, ref.specifier, knownFiles);
        if (resolved) targets.push(resolved);
      }
      graph.set(file.relativePath, targets);
    }

    expect(findCycles(graph)).toEqual([]);
  });

  it('has zero circular dependencies across top-level src/ modules', () => {
    const moduleEdges = new Map<string, Set<string>>();
    for (const file of sourceFiles) {
      let edges = moduleEdges.get(file.packageName);
      if (!edges) {
        edges = new Set<string>();
        moduleEdges.set(file.packageName, edges);
      }
      for (const ref of file.imports) {
        const resolved = resolveRelativeImport(file, ref.specifier, knownFiles);
        if (!resolved) continue;
        const targetModule = resolveModuleName(resolved);
        if (targetModule !== file.packageName) {
          edges.add(targetModule);
        }
      }
    }

    const graph = new Map<string, readonly string[]>(
      [...moduleEdges.entries()].map(([mod, deps]) => [mod, [...deps].sort()])
    );
    expect(findCycles(graph)).toEqual([]);
  });

  it('forbids cross-module deep imports (must import target module public index.ts)', () => {
    const violations: string[] = [];
    for (const file of sourceFiles) {
      for (const ref of file.imports) {
        const resolved = resolveRelativeImport(file, ref.specifier, knownFiles);
        if (!resolved) continue;
        const targetModule = resolveModuleName(resolved);
        if (targetModule === file.packageName) continue;

        const expectedEntry = getModuleEntryPoint(targetModule);
        if (resolved !== expectedEntry) {
          violations.push(
            `${file.relativePath} (${file.packageName}) deep-imports "${ref.specifier}" -> ${resolved}; import "${expectedEntry}" instead.`
          );
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('enforces the Allowed Dependency Matrix for internal modules and external specifiers', () => {
    const violations: string[] = [];

    for (const file of sourceFiles) {
      const rule = MODULE_BOUNDARY_RULES[file.packageName];
      if (!rule) continue;

      for (const ref of file.imports) {
        const resolved = resolveRelativeImport(file, ref.specifier, knownFiles);
        if (resolved) {
          const targetModule = resolveModuleName(resolved);
          if (!isAllowedModuleDependency(file.packageName, targetModule)) {
            violations.push(
              `${file.relativePath} (${file.packageName}) imports forbidden module "${targetModule}" via "${ref.specifier}".`
            );
          }
          continue;
        }

        if (isForbiddenExternalSpecifier(rule, ref.specifier)) {
          violations.push(
            `${file.relativePath} (${file.packageName}) has forbidden external import "${ref.specifier}".`
          );
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it('forbids direct console.* usage inside src/rules/', () => {
    const violations: string[] = [];
    for (const file of sourceFiles) {
      const rule = MODULE_BOUNDARY_RULES[file.packageName];
      if (!rule?.forbidConsole) continue;
      const content = readFileSync(file.absolutePath, 'utf8');
      const sourceFile = ts.createSourceFile(
        file.absolutePath,
        content,
        ts.ScriptTarget.Latest,
        true
      );
      let hasConsoleCall = false;
      const visit = (node: ts.Node): void => {
        if (hasConsoleCall) return;
        if (
          ts.isCallExpression(node) &&
          ts.isPropertyAccessExpression(node.expression) &&
          ts.isIdentifier(node.expression.expression) &&
          node.expression.expression.text === 'console'
        ) {
          hasConsoleCall = true;
          return;
        }
        ts.forEachChild(node, visit);
      };
      visit(sourceFile);
      if (hasConsoleCall) {
        violations.push(
          `${file.relativePath} calls console.*; rules must be pure and report via context.report().`
        );
      }
    }
    expect(violations).toEqual([]);
  });

  it('permanently bans @ngcompass/rules or Angular framework references inside src/analysis/', () => {
    const violations: string[] = [];
    for (const file of sourceFiles) {
      if (file.packageName !== 'analysis') continue;
      const content = readFileSync(file.absolutePath, 'utf8');
      if (
        content.includes('@ngcompass/rules') ||
        content.includes('frameworks/angular')
      ) {
        violations.push(
          `${file.relativePath} references rules or frameworks/angular; analysis must remain framework-neutral.`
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
