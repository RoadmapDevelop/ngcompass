import { createMemoryFileSystemPort } from '../../core/index.js';
import { debug, Locator, type FileSystemPort } from '../../core/index.js';
import { parseTs } from '../../languages/index.js';
import { computeFileCallGraph } from './call-graph-analyzer.js';
import type { FileCallGraph } from '../models/index.js';

export async function analyzeFileCallGraph(
  absFile: string,
  fs: FileSystemPort = createMemoryFileSystemPort()
): Promise<FileCallGraph | null> {
  let content: string;
  try {
    content = await fs.readFile(absFile);
  } catch (error: unknown) {
    debug('engine', `Callgraph could not read ${absFile}: ${String(error)}`);
    return null;
  }

  try {
    const { program } = parseTs(content, absFile);
    return computeFileCallGraph(program, new Locator(content));
  } catch (error: unknown) {
    debug('engine', `Callgraph could not parse ${absFile}: ${String(error)}`);
    return null;
  }
}
