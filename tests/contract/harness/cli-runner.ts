/**
 * @fileoverview Deterministic CLI process runner for characterization and contract tests.
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HARNESS_DIR = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(HARNESS_DIR, '..', '..', '..');
export const CLI_BINARY_PATH = path.join(
  REPO_ROOT,
  'packages',
  'cli',
  'dist',
  'cli.js'
);

const DEFAULT_TIMEOUT_MS = 120_000;
const ANSI_ESCAPE_RE = /\u001b\[[0-9;]*[a-zA-Z]/g;

export interface CliRunOptions {
  readonly cwd: string;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly timeoutMs?: number;
}

export interface CliRunResult {
  readonly exitCode: number;
  readonly stdout: string;
  readonly stderr: string;
}

export function stripAnsi(value: string): string {
  return value.replace(ANSI_ESCAPE_RE, '');
}

/**
 * Spawns the built ngcompass CLI binary in an isolated subprocess with colors disabled.
 */
export function runNgCompassCli(
  args: readonly string[],
  options: CliRunOptions
): Promise<CliRunResult> {
  if (!existsSync(CLI_BINARY_PATH)) {
    return Promise.reject(
      new Error(
        `Built CLI binary not found at ${CLI_BINARY_PATH}. Run "pnpm build" before running contract tests.`
      )
    );
  }

  return new Promise<CliRunResult>((resolve, reject) => {
    const child = spawn(process.execPath, [CLI_BINARY_PATH, ...args], {
      cwd: options.cwd,
      env: {
        ...process.env,
        NO_COLOR: '1',
        FORCE_COLOR: '0',
        CI: 'true',
        ...options.env,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const stdoutChunks: string[] = [];
    const stderrChunks: string[] = [];
    let settled = false;

    const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill();
      reject(
        new Error(
          `ngcompass CLI timed out after ${timeoutMs}ms: ${args.join(' ')}`
        )
      );
    }, timeoutMs);

    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => stdoutChunks.push(chunk));
    child.stderr.on('data', (chunk: string) => stderrChunks.push(chunk));

    child.on('error', (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(error);
    });

    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        exitCode: code ?? 1,
        stdout: stripAnsi(stdoutChunks.join('')),
        stderr: stripAnsi(stderrChunks.join('')),
      });
    });
  });
}
