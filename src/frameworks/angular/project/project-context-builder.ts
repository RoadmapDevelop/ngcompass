/**
 * @fileoverview Coordinator assembling ProjectContext from decomposed graph and NgModule builders.
 */
import ts from 'typescript';
import { debug } from '../../../core/index.js';
import type {
  ComponentFiles,
  NgModuleInfo,
  ProjectContext,
} from '../../../core/index.js';
import {
  buildComponentGraph,
  buildTemplateToComponentMap,
} from './component-graph-builder.js';
import {
  buildImportGraphs,
  buildProjectFileSet,
  countEdges,
  detectBarrelFiles,
} from './import-graph-builder.js';
import { buildNgModuleMap } from './ngmodule-map-builder.js';

export { buildImportGraphOnly } from './import-graph-builder.js';

export function buildProjectContext(
  program: ts.Program,
  files: ReadonlyArray<string>,
  rootDir: string,
  componentFiles?: ReadonlyMap<string, ComponentFiles>
): ProjectContext {
  const start = performance.now();

  const projectFileSet = buildProjectFileSet(files, rootDir, program);
  const { importGraph, reverseImportGraph, externalDeps } = buildImportGraphs(
    program,
    projectFileSet
  );
  const barrelFiles = detectBarrelFiles(program, projectFileSet);

  const componentGraph =
    componentFiles ?? buildComponentGraph(projectFileSet, program);
  const templateToComponent = buildTemplateToComponentMap(componentGraph);

  const { ngModuleMap, standaloneComponents, classToFile } = buildNgModuleMap(
    program,
    projectFileSet
  );

  const edgeCount = countEdges(importGraph);
  debug(
    'engine',
    `ProjectContext built in ${(performance.now() - start).toFixed(2)}ms` +
      ` — ${projectFileSet.size} files, ${edgeCount} import edges,` +
      ` ${barrelFiles.size} barrels, ${externalDeps.size} files with ext deps,` +
      ` ${componentGraph.size} components, ${templateToComponent.size} template↔component links,` +
      ` ${ngModuleMap.size} NgModules/standalone, ${standaloneComponents.size} standalone`
  );

  return {
    importGraph: importGraph as ReadonlyMap<string, ReadonlySet<string>>,
    reverseImportGraph: reverseImportGraph as ReadonlyMap<
      string,
      ReadonlySet<string>
    >,
    ngModuleMap: ngModuleMap as ReadonlyMap<string, NgModuleInfo>,
    standaloneComponents: standaloneComponents as ReadonlySet<string>,
    classToFile: classToFile as ReadonlyMap<string, string>,
    componentGraph,
    projectFiles: projectFileSet,
    rootDir,
    barrelFiles: barrelFiles as ReadonlySet<string>,
    externalDeps: externalDeps as ReadonlyMap<string, ReadonlySet<string>>,
    templateToComponent: templateToComponent as ReadonlyMap<string, string>,
  };
}
