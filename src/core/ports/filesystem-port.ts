/**
 * @fileoverview Minimal filesystem boundary port (ARC-21).
 *
 * Domain modules (scanner, planner, engine, reporters) depend on FileSystemPort
 * rather than importing node:fs directly.
 */

export interface FileStat {
  readonly size: number;
  readonly mtimeMs: number;
  readonly isFile: boolean;
  readonly isDirectory: boolean;
}

export interface DirectoryEntry {
  readonly name: string;
  readonly isFile: boolean;
  readonly isDirectory: boolean;
}

export interface FileSystemPort {
  readFile(filePath: string): Promise<string>;
  writeFile(filePath: string, content: string): Promise<void>;
  exists(filePath: string): Promise<boolean>;
  stat(filePath: string): Promise<FileStat>;
  readdir(dirPath: string): Promise<readonly string[]>;
  readdirEntries?(dirPath: string): Promise<readonly DirectoryEntry[]>;
  readFileSync?(filePath: string): string;
  writeFileSync?(filePath: string, content: string): void;
  existsSync?(filePath: string): boolean;
}
