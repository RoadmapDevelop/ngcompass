import * as path from 'node:path';
import { LRUCache } from 'lru-cache';
import {
  extractTemplateFromProgram,
  parseCss,
  parseHtml,
  parseTs,
} from '../parsers/index.js';
import type {
  FileSystemPort,
  StyleAst,
  TemplateAst,
  AnalysisContext,
} from '../../core/index.js';
import type { Program } from 'oxc-parser';

const CSS_EXTENSIONS = new Set(['.css', '.scss', '.sass', '.less']);

const FILE_CACHE_MAX = 128;
const PROGRAM_CACHE_MAX = 64;
const TEMPLATE_CACHE_MAX = 64;
const STYLE_CACHE_MAX = 64;

function getOrLoad<T extends {}>(
  cache: LRUCache<string, T>,
  key: string,
  loader: () => T
): T {
  const cached = cache.get(key);
  if (cached !== undefined) return cached;
  const value = loader();
  cache.set(key, value);
  return value;
}

function loadStyleAst(
  filePath: string,
  readFileCached: (p: string) => Promise<string>
): Promise<StyleAst | undefined> {
  const ext = path.extname(filePath).toLowerCase();
  if (!CSS_EXTENSIONS.has(ext)) {
    return Promise.resolve<StyleAst | undefined>(undefined);
  }
  return readFileCached(filePath).then(
    (content) => parseCss(content, filePath) as StyleAst
  );
}

function createContextCaches() {
  return {
    file: new LRUCache<string, Promise<string>>({ max: FILE_CACHE_MAX }),
    program: new LRUCache<string, Promise<Program>>({ max: PROGRAM_CACHE_MAX }),
    template: new LRUCache<string, Promise<TemplateAst | undefined>>({
      max: TEMPLATE_CACHE_MAX,
    }),
    style: new LRUCache<string, Promise<StyleAst | undefined>>({
      max: STYLE_CACHE_MAX,
    }),
  };
}

type ContextCaches = ReturnType<typeof createContextCaches>;

function evictFromCaches(caches: ContextCaches, filePath: string): void {
  caches.file.delete(filePath);
  caches.program.delete(filePath);
  caches.template.delete(filePath);
  caches.style.delete(filePath);
}

function clearCaches(caches: ContextCaches): void {
  caches.file.clear();
  caches.program.clear();
  caches.template.clear();
  caches.style.clear();
}

export function createAnalysisContext(
  rootDir: string,
  fs: FileSystemPort
): AnalysisContext {
  const caches = createContextCaches();
  const readFileCached = (filePath: string): Promise<string> =>
    getOrLoad(caches.file, filePath, () => readFileSafe(rootDir, filePath, fs));
  const getProgram = (filePath: string): Promise<Program> =>
    getOrLoad(caches.program, filePath, () =>
      readFileCached(filePath).then(
        (content) => parseTs(content, filePath).program
      )
    );

  return {
    rootDir,
    readFile: readFileCached,
    getProgram,
    getTemplate: (filePath: string): Promise<TemplateAst | undefined> =>
      getOrLoad(caches.template, filePath, () =>
        resolveTemplate(filePath, readFileCached, getProgram)
      ),
    getStyle: (filePath: string): Promise<StyleAst | undefined> =>
      getOrLoad(caches.style, filePath, () =>
        loadStyleAst(filePath, readFileCached)
      ),
    evict: (filePath: string): void => evictFromCaches(caches, filePath),
    dispose: (): void => clearCaches(caches),
  };
}

const readFileSafe = async (
  rootDir: string,
  filePath: string,
  fs: FileSystemPort
): Promise<string> => {
  try {
    return await fs.readFile(path.resolve(rootDir, filePath));
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    throw new Error(`Cannot read file: ${filePath}. ${msg}`);
  }
};

const resolveTemplate = async (
  filePath: string,
  readFileCached: (p: string) => Promise<string>,
  getProgram: (p: string) => Promise<Program>
): Promise<TemplateAst | undefined> => {
  const extracted = await resolveTemplateContent(
    filePath,
    readFileCached,
    getProgram
  );
  if (!extracted || !extracted.content) return undefined;
  return parseHtml(extracted.content, extracted.startOffset);
};

interface ResolvedTemplate {
  content: string;

  startOffset: number;
}

const resolveTemplateContent = async (
  filePath: string,
  readFileCached: (p: string) => Promise<string>,
  getProgram: (p: string) => Promise<Program>
): Promise<ResolvedTemplate | null> => {
  const ext = path.extname(filePath);

  if (ext === '.html') {
    const content = await readFileCached(filePath);
    return { content, startOffset: 0 };
  }

  if (ext === '.ts') {
    const program = await getProgram(filePath);
    const extracted = extractTemplateFromProgram(program);
    return extracted.content ? extracted : null;
  }

  return null;
};
