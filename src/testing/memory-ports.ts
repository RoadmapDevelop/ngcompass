/**
 * @fileoverview In-memory infrastructure ports and virtual workspace factory
 * for deterministic rule and kernel tests ("./testing").
 */
export {
  createMemoryCachePort,
  createMemoryFileSystemPort,
  createMemoryGitPort,
  createMemoryWorkerPort,
} from '@ngcompass/common';
import type { Workspace } from '@ngcompass/common';

export function createVirtualWorkspace(
  files: Readonly<Record<string, string>>,
  root = '/virtual-workspace'
): Workspace {
  return {
    root,
    files: Object.keys(files).sort(),
    readFile: async (relativePath: string): Promise<string | undefined> =>
      files[relativePath],
    exists: async (relativePath: string): Promise<boolean> =>
      relativePath in files,
  };
}
