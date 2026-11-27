import type { FileType } from './file.js';

export interface ComponentNode {
  tsPath: string;
  templatePath?: string;
  stylePaths: string[];
  specPath?: string;
  type: FileType;
}

export interface ComponentGraphLookup {
  getResources(tsPath: string): ComponentNode | undefined;
}
