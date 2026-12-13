import * as path from 'node:path';
import type { FileSystemPort } from '../../../core/index.js';
import {
  extractStyleUrls,
  extractTemplateUrl,
} from './decorator-references.js';
import type { ComponentNode } from '../models/index.js';

interface ComponentResourceLookup {
  readonly comp: string;
  readonly dir: string;
  readonly baseNamePath: string;
  readonly dirFiles: string[];
  readonly dirFileSet: Set<string>;
  readonly fileSet: Set<string>;
  readonly fs?: FileSystemPort;
}

function groupFilesByDirectory(
  files: ReadonlyArray<string>
): Map<string, string[]> {
  const byDirectory = new Map<string, string[]>();
  for (const file of files) {
    const dir = path.dirname(file);
    const existing = byDirectory.get(dir);
    if (existing) existing.push(file);
    else byDirectory.set(dir, [file]);
  }
  return byDirectory;
}

export class ComponentDependencyGraph {
  private readonly graph = new Map<string, ComponentNode>();

  async build(
    files: ReadonlyArray<string>,
    fs?: FileSystemPort
  ): Promise<void> {
    this.graph.clear();
    const fileSet = new Set(files);
    const byDirectory = groupFilesByDirectory(files);

    for (const [dir, dirFiles] of byDirectory) {
      await this.indexDirectoryComponents(dir, dirFiles, { fileSet, fs });
    }
  }

  private async indexDirectoryComponents(
    dir: string,
    dirFiles: string[],
    ctx: { readonly fileSet: Set<string>; readonly fs?: FileSystemPort }
  ): Promise<void> {
    const dirFileSet = new Set(dirFiles);
    const components = dirFiles.filter((f) => f.endsWith('.component.ts'));

    for (const comp of components) {
      const baseName = path.basename(comp, '.component.ts');
      const lookup: ComponentResourceLookup = {
        comp,
        dir,
        baseNamePath: path.join(dir, baseName),
        dirFiles,
        dirFileSet,
        fileSet: ctx.fileSet,
        fs: ctx.fs,
      };
      this.graph.set(comp, await buildComponentNode(lookup));
    }
  }

  getResources(tsPath: string): ComponentNode | undefined {
    return this.graph.get(tsPath);
  }
}

const buildComponentNode = async (
  lookup: ComponentResourceLookup
): Promise<ComponentNode> => ({
  tsPath: lookup.comp,
  templatePath: await resolveTemplate(lookup),
  stylePaths: await resolveStyles(lookup),
  specPath: resolveSpec(lookup.baseNamePath, lookup.dirFileSet),
  type: 'component',
});

const resolveTemplate = async (
  lookup: ComponentResourceLookup
): Promise<string | undefined> => {
  const candidates = [
    `${lookup.baseNamePath}.component.html`,
    `${lookup.baseNamePath}.html`,
  ];
  const convention = candidates.find((t) => lookup.dirFileSet.has(t));
  if (convention) return convention;
  return extractTemplateUrl(lookup.comp, lookup.dir, {
    fileSet: lookup.fileSet,
    fs: lookup.fs,
  });
};

const resolveStyles = async (
  lookup: ComponentResourceLookup
): Promise<string[]> => {
  const { baseNamePath, dirFiles } = lookup;
  const conventional = dirFiles.filter((f) => {
    if (!f.startsWith(baseNamePath)) return false;
    const ext = path.extname(f);
    if (
      f === `${baseNamePath}.component${ext}` ||
      f === `${baseNamePath}${ext}`
    ) {
      return /\.(css|scss|sass|less)$/.test(ext);
    }
    return false;
  });
  if (conventional.length > 0) return conventional;
  return extractStyleUrls(lookup.comp, lookup.dir, {
    fileSet: lookup.fileSet,
    fs: lookup.fs,
  });
};

const resolveSpec = (
  baseNamePath: string,
  dirFileSet: Set<string>
): string | undefined => {
  const candidates = [
    `${baseNamePath}.component.spec.ts`,
    `${baseNamePath}.spec.ts`,
  ];
  return candidates.find((c) => dirFileSet.has(c));
};
