/**
 * @fileoverview Application facades wrapping framework-neutral analysis utilities
 * with concrete Node filesystem defaults for CLI commands.
 */
import {
  buildImportGraphOxc as buildImportGraphCore,
  collectNeighborhood,
  computeFileUnit as computeFileUnitCore,
  computeProjectComplexity as computeProjectComplexityCore,
  filterCyclesByNeighborhood,
  findCircularDependencies,
  scopeGraphToNodes,
  type FileComplexity,
  type FileUnitGraph,
  type ImportGraphResult,
  type OxcGraphOptions,
  type ProjectComplexityOptions,
  type VisualizeError,
} from '../../analysis/index.js';
import type { FileSystemPort, Result } from '../../core/index.js';
import { defaultNodeFileSystemPort } from '../../infrastructure/index.js';

export {
  collectNeighborhood,
  filterCyclesByNeighborhood,
  findCircularDependencies,
  scopeGraphToNodes,
};
export type { FileComplexity, ImportGraphResult, OxcGraphOptions, ProjectComplexityOptions };

export function buildImportGraphOxc(
  files: ReadonlyArray<string>,
  options: OxcGraphOptions
): Promise<ImportGraphResult> {
  return buildImportGraphCore(files, {
    fs: defaultNodeFileSystemPort,
    ...options,
  });
}

export function computeProjectComplexity(
  files: ReadonlyArray<string>,
  options: ProjectComplexityOptions
): Promise<readonly FileComplexity[]> {
  return computeProjectComplexityCore(files, {
    fs: defaultNodeFileSystemPort,
    ...options,
  });
}

export function computeFileUnit(
  entryPath: string,
  fs: FileSystemPort = defaultNodeFileSystemPort
): Promise<Result<FileUnitGraph, VisualizeError>> {
  return computeFileUnitCore(entryPath, fs);
}
