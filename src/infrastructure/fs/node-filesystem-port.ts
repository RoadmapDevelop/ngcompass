/**
 * @fileoverview Node.js FileSystemPort adapter (ARC-21).
 */
import {
  existsSync as fsExistsSync,
  readFileSync as fsReadFileSync,
  writeFileSync as fsWriteFileSync,
} from 'node:fs';
import {
  access,
  mkdir,
  readdir,
  readFile,
  stat,
  writeFile,
} from 'node:fs/promises';
import path from 'node:path';
import type {
  DirectoryEntry,
  FileStat,
  FileSystemPort,
} from '../../core/index.js';

export function createNodeFileSystemPort(): FileSystemPort {
  return {
    async readFile(filePath: string): Promise<string> {
      return readFile(filePath, 'utf8');
    },
    async writeFile(filePath: string, content: string): Promise<void> {
      await mkdir(path.dirname(filePath), { recursive: true });
      await writeFile(filePath, content, 'utf8');
    },
    async exists(filePath: string): Promise<boolean> {
      try {
        await access(filePath);
        return true;
      } catch {
        return false;
      }
    },
    async stat(filePath: string): Promise<FileStat> {
      const info = await stat(filePath);
      return {
        size: info.size,
        mtimeMs: info.mtimeMs,
        isFile: info.isFile(),
        isDirectory: info.isDirectory(),
      };
    },
    async readdir(dirPath: string): Promise<readonly string[]> {
      return readdir(dirPath);
    },
    async readdirEntries(dirPath: string): Promise<readonly DirectoryEntry[]> {
      const entries = await readdir(dirPath, { withFileTypes: true });
      return entries.map((entry) => ({
        name: entry.name,
        isFile: entry.isFile(),
        isDirectory: entry.isDirectory(),
      }));
    },
    readFileSync(filePath: string): string {
      return fsReadFileSync(filePath, 'utf8');
    },
    writeFileSync(filePath: string, content: string): void {
      fsWriteFileSync(filePath, content, 'utf8');
    },
    existsSync(filePath: string): boolean {
      return fsExistsSync(filePath);
    },
  };
}

export const defaultNodeFileSystemPort: FileSystemPort =
  createNodeFileSystemPort();
