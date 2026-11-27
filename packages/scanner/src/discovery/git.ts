import path from 'node:path';
import { debug, type FileSystemPort, type GitPort } from '@ngcompass/common';
import { defaultNodeFileSystemPort, defaultNodeGitPort } from '@ngcompass/cache';
import { describeError } from './error-message.js';

export const isGitRepo = async (
  dir: string,
  git: GitPort = defaultNodeGitPort
): Promise<boolean> => git.isRepository(dir);

export const executeGitDiscovery = async (
  rootDir: string,
  git: GitPort = defaultNodeGitPort
): Promise<string[]> => [...(await git.listFiles(rootDir))];

export const getRepoFingerprint = async (
  dir: string,
  git: GitPort = defaultNodeGitPort,
  fs: FileSystemPort = defaultNodeFileSystemPort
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

export const getDirectoryFingerprint = async (
  dir: string,
  fs: FileSystemPort = defaultNodeFileSystemPort
): Promise<string> => {
  try {
    const entryNames = await fs.readdir(dir);
    const statResults = await Promise.allSettled(
      entryNames.map((name) => fs.stat(path.join(dir, name)))
    );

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
    return `dir-${entryNames.length}-${statSuccessCount}-${totalSize}-${latestMtime}`;
  } catch (error) {
    debug(
      'scanner',
      `Failed to get directory fingerprint: ${describeError(error)}`
    );
    return '';
  }
};
