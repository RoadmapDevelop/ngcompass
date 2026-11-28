import type {
  FileSystemPort,
  ImportGraphResult,
  ParserOptions,
} from '../../core/index.js';

export type { ImportGraphResult };

export interface OxcGraphOptions {
  readonly rootDir: string;
  readonly parserOptions?: ParserOptions;
  readonly concurrency?: number;
  readonly onProgress?: (parsed: number, total: number) => void;
  readonly fs?: FileSystemPort;
}
