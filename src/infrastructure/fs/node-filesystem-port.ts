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

async function writeFileEnsuringDir(
  filePath: string,
  content: string
): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, content, 'utf8');
}

async function pathExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function statPath(filePath: string): Promise<FileStat> {
  const info = await stat(filePath);
  return {
    size: info.size,
    mtimeMs: info.mtimeMs,
    isFile: info.isFile(),
    isDirectory: info.isDirectory(),
  };
}

async function readDirectoryEntries(
  dirPath: string
): Promise<readonly DirectoryEntry[]> {
  const entries = await readdir(dirPath, { withFileTypes: true });
  return entries.map((entry) => ({
    name: entry.name,
    isFile: entry.isFile(),
    isDirectory: entry.isDirectory(),
  }));
}

export function createNodeFileSystemPort(): FileSystemPort {
  return {
    readFile: (filePath: string): Promise<string> => readFile(filePath, 'utf8'),
    writeFile: writeFileEnsuringDir,
    exists: pathExists,
    stat: statPath,
    readdir: (dirPath: string): Promise<readonly string[]> => readdir(dirPath),
    readdirEntries: readDirectoryEntries,
    readFileSync: (filePath: string): string => fsReadFileSync(filePath, 'utf8'),
    writeFileSync: (filePath: string, content: string): void => {
      fsWriteFileSync(filePath, content, 'utf8');
    },
    existsSync: (filePath: string): boolean => fsExistsSync(filePath),
  };
}

export const defaultNodeFileSystemPort: FileSystemPort =
  createNodeFileSystemPort();
