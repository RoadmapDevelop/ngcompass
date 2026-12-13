/**
 * @fileoverview Subprocess runner that invokes the built ngcompass CLI with
 * the ARC-02 memory probe preloaded and measures wall-clock duration + peak RSS/heap.
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CLI_BINARY_PATH, stripAnsi } from '../contract/harness/cli-runner.js';

const PERF_DIR = path.dirname(fileURLToPath(import.meta.url));
const MEMORY_PROBE_URL = pathToFileURL(
  path.join(PERF_DIR, 'memory-probe.mjs')
).href;

export interface MemoryMetrics {
  readonly peakRssBytes: number;
  readonly peakHeapUsedBytes: number;
  readonly peakHeapTotalBytes: number;
}

export interface ProbeInvocationResult {
  readonly exitCode: number;
  readonly stdout: string;
  readonly stderr: string;
  readonly durationMs: number;
  readonly memory: MemoryMetrics;
}

async function readMemoryProbeFile(probeFile: string): Promise<MemoryMetrics> {
  const raw = await fs.readFile(probeFile, 'utf8');
  const parsed = JSON.parse(raw) as Partial<MemoryMetrics>;
  return {
    peakRssBytes: parsed.peakRssBytes ?? 0,
    peakHeapUsedBytes: parsed.peakHeapUsedBytes ?? 0,
    peakHeapTotalBytes: parsed.peakHeapTotalBytes ?? 0,
  };
}

function spawnProbedProcess(
  args: readonly string[],
  cwd: string,
  probeFile: string,
  timeoutMs: number
): Promise<{ exitCode: number; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      ['--import', MEMORY_PROBE_URL, CLI_BINARY_PATH, ...args],
      {
        cwd,
        env: {
          ...process.env,
          NO_COLOR: '1',
          FORCE_COLOR: '0',
          CI: 'true',
          NGCOMPASS_MEMORY_PROBE_OUT: probeFile,
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      }
    );

    const stdoutChunks: string[] = [];
    const stderrChunks: string[] = [];
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill();
      reject(new Error(`Benchmark CLI timed out after ${timeoutMs}ms`));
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

/**
 * Runs the built CLI binary with the memory probe preloaded and returns timing + peak memory.
 */
export async function runProbedCli(
  args: readonly string[],
  cwd: string,
  timeoutMs: number
): Promise<ProbeInvocationResult> {
  if (!existsSync(CLI_BINARY_PATH)) {
    throw new Error(
      `Built CLI binary not found at ${CLI_BINARY_PATH}. Run "pnpm build" first.`
    );
  }

  const probeDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ngcompass-probe-'));
  const probeFile = path.join(probeDir, 'memory.json');

  try {
    const start = performance.now();
    const { exitCode, stdout, stderr } = await spawnProbedProcess(
      args,
      cwd,
      probeFile,
      timeoutMs
    );
    const durationMs = performance.now() - start;
    const memory = await readMemoryProbeFile(probeFile);
    return { exitCode, stdout, stderr, durationMs, memory };
  } finally {
    await fs.rm(probeDir, { recursive: true, force: true });
  }
}
