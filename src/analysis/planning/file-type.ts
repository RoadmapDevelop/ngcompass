import path from 'node:path';
import type { FileType } from './models/index.js';

export const ANGULAR_DECORATOR_RE =
  /@(Component|Directive|Pipe|Injectable|NgModule)\s*[({]/;

const SUFFIX_FILE_TYPES: ReadonlyArray<readonly [string, FileType]> = [
  ['.component.ts', 'component'],
  ['.directive.ts', 'directive'],
  ['.pipe.ts', 'pipe'],
  ['.service.ts', 'service'],
  ['.module.ts', 'module'],
  ['.guard.ts', 'guard'],
  ['.config.ts', 'config'],
  ['.spec.ts', 'spec'],
  ['.test.ts', 'spec'],
];

const STYLE_EXTENSIONS = new Set(['.css', '.scss', '.sass', '.less']);

export const detectFileType = (filePath: string): FileType => {
  const basename = path.basename(filePath);
  for (const [suffix, fileType] of SUFFIX_FILE_TYPES) {
    if (basename.endsWith(suffix)) return fileType;
  }

  const ext = path.extname(filePath);
  if (ext === '.html') return 'template';
  if (STYLE_EXTENSIONS.has(ext)) return 'style';
  if (ext === '.json') return 'config';
  if (ext === '.ts') return 'logic';
  return 'unknown';
};

export const isTypeScriptFile = (filePath: string): boolean => {
  return path.extname(filePath) === '.ts';
};

export const isTemplateFile = (filePath: string): boolean => {
  return path.extname(filePath) === '.html';
};

export const isStyleFile = (filePath: string): boolean => {
  const ext = path.extname(filePath);
  return (
    ext === '.css' || ext === '.scss' || ext === '.sass' || ext === '.less'
  );
};

export const isSpecFile = (filePath: string): boolean => {
  return path.basename(filePath).endsWith('.spec.ts');
};

export const isComponentFile = (filePath: string): boolean => {
  return path.basename(filePath).endsWith('.component.ts');
};

export const getBaseName = (filePath: string): string => {
  const basename = path.basename(filePath);

  const suffixes = [
    '.component.ts',
    '.directive.ts',
    '.pipe.ts',
    '.service.ts',
    '.module.ts',
    '.guard.ts',
    '.spec.ts',
  ];

  for (const suffix of suffixes) {
    if (basename.endsWith(suffix)) {
      return basename.slice(0, -suffix.length);
    }
  }

  return path.basename(filePath, path.extname(filePath));
};
