/**
 * @fileoverview Minimal Git CLI boundary port (ARC-21).
 */

export interface GitPort {
  isRepository(dir: string): Promise<boolean>;
  listFiles(rootDir: string): Promise<readonly string[]>;
  getHeadCommit(dir: string): Promise<string | undefined>;
  getRepositoryRoot(dir: string): Promise<string | undefined>;
  getChangedFiles?(dir: string, sinceRef?: string): Promise<readonly string[]>;
}
