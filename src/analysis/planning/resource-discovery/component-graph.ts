import * as path from 'node:path';
import type { FileSystemPort } from '../../../core/index.js';
import {
  extractStyleUrls,
  extractTemplateUrl,
} from './decorator-references.js';
import type { ComponentNode } from '../models/index.js';

export class ComponentDependencyGraph {
  private readonly graph = new Map<string, ComponentNode>();

  async build(
    files: ReadonlyArray<string>,
    fs?: FileSystemPort
  ): Promise<void> {
    this.graph.clear();
    const fileSet = new Set(files);

    const byDirectory = new Map<string, string[]>();
    for (const file of files) {
      const dir = path.dirname(file);
      const existing = byDirectory.get(dir);
      if (existing) existing.push(file);
      else byDirectory.set(dir, [file]);
    }

    for (const [dir, dirFiles] of byDirectory) {
      const dirFileSet = new Set(dirFiles);
      const components = dirFiles.filter((f) => f.endsWith('.component.ts'));

      for (const comp of components) {
        const baseName = path.basename(comp, '.component.ts');
        const baseNamePath = path.join(dir, baseName);

        const templatePath = await resolveTemplate(
          comp,
          dir,
          baseNamePath,
          dirFileSet,
          fileSet,
          fs
        );
        const stylePaths = await resolveStyles(
          comp,
          dir,
          baseNamePath,
          dirFiles,
          fileSet,
          fs
        );
        const specPath = resolveSpec(baseNamePath, dirFileSet);

        this.graph.set(comp, {
          tsPath: comp,
          templatePath,
          stylePaths,
          specPath,
          type: 'component',
        });
      }
    }
  }

  getResources(tsPath: string): ComponentNode | undefined {
    return this.graph.get(tsPath);
  }
}

const resolveTemplate = async (
  comp: string,
  dir: string,
  baseNamePath: string,
  dirFileSet: Set<string>,
  fileSet: Set<string>,
  fs?: FileSystemPort
): Promise<string | undefined> => {
  const candidates = [`${baseNamePath}.component.html`, `${baseNamePath}.html`];
  const convention = candidates.find((t) => dirFileSet.has(t));
  if (convention) return convention;
  return extractTemplateUrl(comp, dir, fileSet, fs);
};

const resolveStyles = async (
  comp: string,
  dir: string,
  baseNamePath: string,
  dirFiles: string[],
  fileSet: Set<string>,
  fs?: FileSystemPort
): Promise<string[]> => {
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
  return extractStyleUrls(comp, dir, fileSet, fs);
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
