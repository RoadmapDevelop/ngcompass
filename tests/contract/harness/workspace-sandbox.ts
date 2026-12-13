/**
 * @fileoverview Isolated temporary workspace lifecycle helpers for fixture-based tests.
 */
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { REPO_ROOT } from './cli-runner.js';

export const FIXTURES_ROOT = path.join(
  REPO_ROOT,
  'tests',
  'fixtures',
  'characterization'
);

export interface WorkspaceSandbox {
  readonly dir: string;
  cleanup(): Promise<void>;
}

/**
 * Copies a named characterization fixture into an isolated temp directory.
 */
export async function createWorkspaceSandbox(
  fixtureName: string
): Promise<WorkspaceSandbox> {
  const sourceDir = path.join(FIXTURES_ROOT, fixtureName);
  const tempRoot = await fs.mkdtemp(
    path.join(os.tmpdir(), `ngcompass-arc01-${fixtureName}-`)
  );
  const workspaceDir = path.join(tempRoot, fixtureName);

  await fs.cp(sourceDir, workspaceDir, { recursive: true });
  const realDir = await fs.realpath(workspaceDir);

  return {
    dir: realDir,
    async cleanup(): Promise<void> {
      await fs.rm(tempRoot, { recursive: true, force: true });
    },
  };
}

/**
 * Creates an empty isolated temp workspace for init/config/cache contract tests.
 */
export async function createEmptySandbox(
  prefix: string
): Promise<WorkspaceSandbox> {
  const tempRoot = await fs.mkdtemp(
    path.join(os.tmpdir(), `ngcompass-arc01-${prefix}-`)
  );
  const realDir = await fs.realpath(tempRoot);

  return {
    dir: realDir,
    async cleanup(): Promise<void> {
      await fs.rm(tempRoot, { recursive: true, force: true });
    },
  };
}

/**
 * Writes a UTF-8 file inside a sandbox, creating parent directories if needed.
 */
export async function writeWorkspaceFile(
  workspaceDir: string,
  relativePath: string,
  content: string
): Promise<string> {
  const fullPath = path.join(workspaceDir, relativePath);
  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, content, 'utf8');
  return fullPath;
}

/**
 * Reads a UTF-8 file from inside a sandbox.
 */
export function readWorkspaceFile(
  workspaceDir: string,
  relativePath: string
): Promise<string> {
  return fs.readFile(path.join(workspaceDir, relativePath), 'utf8');
}
