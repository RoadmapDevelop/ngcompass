import {
  createMemoryFileSystemPort,
  createMemoryGitPort,
  debug,
  type FileSystemPort,
  type GitPort,
} from '../../../core/index.js';
import path from 'node:path';
import { describeError } from './error-message.js';

export const isGitRepo = async (
  dir: string,
  git: GitPort = createMemoryGitPort()
): Promise<boolean> => git.isRepository(dir);

export const executeGitDiscovery = async (
  rootDir: string,
  git: GitPort = createMemoryGitPort()
): Promise<string[]> => [...(await git.listFiles(rootDir))];

export const getRepoFingerprint = async (
  dir: string,
  git: GitPort = createMemoryGitPort(),
  fs: FileSystemPort = createMemoryFileSystemPort()
): Promise<string> => {
  const head = await git.getHeadCommit(dir);
  if (!head) return '';

  const root = await git.getRepositoryRoot(dir);
  if (!root) return head;

  try {
    const indexPath = path.join(root, '.git', 'index');
    const fileStats = await fs.stat(indexPath);
    return `${head}-${fileStats.mtimeMs}`;
  } catch (err) {
    debug(
      'scanner',
      `Could not stat .git/index, falling back to HEAD-only fingerprint: ${describeError(err)}`
    );
    return head;
  }
};

function summarizeDirectoryStats(
  entryCount: number,
  statResults: ReadonlyArray<
    PromiseSettledResult<{ readonly size: number; readonly mtimeMs: number }>
  >
): string {
  let totalSize = 0;
  let latestMtime = 0;
  let statSuccessCount = 0;

  for (const result of statResults) {
    if (result.status !== 'fulfilled') continue;
    totalSize += result.value.size;
    if (result.value.mtimeMs > latestMtime) {
      latestMtime = result.value.mtimeMs;
    }
    statSuccessCount++;
  }
  return `dir-${entryCount}-${statSuccessCount}-${totalSize}-${latestMtime}`;
}

export const getDirectoryFingerprint = async (
  dir: string,
  fs: FileSystemPort = createMemoryFileSystemPort()
): Promise<string> => {
  try {
    const entryNames = await fs.readdir(dir);
    const statResults = await Promise.allSettled(
      entryNames.map((name) => fs.stat(path.join(dir, name)))
    );
    return summarizeDirectoryStats(entryNames.length, statResults);
  } catch (error) {
    debug(
      'scanner',
      `Failed to get directory fingerprint: ${describeError(error)}`
    );
    return '';
  }
};
