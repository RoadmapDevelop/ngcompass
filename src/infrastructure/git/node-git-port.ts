/**
 * @fileoverview Node.js GitPort adapter using git CLI subprocesses (ARC-21).
 */
import { spawn } from 'node:child_process';
import path from 'node:path';
import { debug, type GitPort } from '../../core/index.js';

interface GitExecResult {
  readonly code: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

function runGit(
  args: readonly string[],
  cwd: string
): Promise<GitExecResult> {
  return new Promise((resolve) => {
    try {
      const child = spawn('git', [...args], { cwd });
      const stdoutChunks: string[] = [];
      const stderrChunks: string[] = [];

      child.stdout.setEncoding('utf8');
      child.stdout.on('data', (chunk: string) => stdoutChunks.push(chunk));
      child.stderr.setEncoding('utf8');
      child.stderr.on('data', (chunk: string) => stderrChunks.push(chunk));

      child.on('close', (code) => {
        resolve({
          code,
          stdout: stdoutChunks.join(''),
          stderr: stderrChunks.join(''),
        });
      });
      child.on('error', (err) => {
        debug('scanner', `Git command failed (${args[0] ?? ''}): ${err.message}`);
        resolve({ code: null, stdout: '', stderr: err.message });
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      debug('scanner', `Git spawn failed: ${message}`);
      resolve({ code: null, stdout: '', stderr: message });
    }
  });
}

export function createNodeGitPort(): GitPort {
  return {
    async isRepository(dir: string): Promise<boolean> {
      const result = await runGit(['rev-parse', '--is-inside-work-tree'], dir);
      return result.code === 0;
    },
    async listFiles(rootDir: string): Promise<readonly string[]> {
      const result = await runGit(
        ['ls-files', '-c', '-o', '--exclude-standard'],
        rootDir
      );
      if (result.code !== 0) {
        const stderr = result.stderr.trim();
        debug(
          'scanner',
          `git ls-files exited with code ${String(result.code)}${stderr ? `: ${stderr}` : ''}`
        );
        return [];
      }

      return result.stdout
        .split('\n')
        .filter((line) => line.trim().length > 0)
        .map((file) => path.resolve(rootDir, file));
    },
    async getHeadCommit(dir: string): Promise<string | undefined> {
      const result = await runGit(['rev-parse', 'HEAD'], dir);
      const trimmed = result.stdout.trim();
      return result.code === 0 && trimmed.length > 0 ? trimmed : undefined;
    },
    async getRepositoryRoot(dir: string): Promise<string | undefined> {
      const result = await runGit(['rev-parse', '--show-toplevel'], dir);
      const trimmed = result.stdout.trim();
      return result.code === 0 && trimmed.length > 0 ? trimmed : undefined;
    },
    async getChangedFiles(
      dir: string,
      sinceRef?: string
    ): Promise<readonly string[]> {
      const args = sinceRef
        ? ['diff', '--name-only', `${sinceRef}...HEAD`]
        : ['status', '--porcelain'];
      const result = await runGit(args, dir);
      if (result.code !== 0) return [];
      const lines = result.stdout
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.length > 0);
      if (sinceRef) {
        return lines.map((file) => path.resolve(dir, file));
      }
      return lines
        .map((line) => line.slice(3).trim())
        .filter((file) => file.length > 0)
        .map((file) => path.resolve(dir, file));
    },
  };
}

export const defaultNodeGitPort: GitPort = createNodeGitPort();
