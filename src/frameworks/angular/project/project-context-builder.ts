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

export interface BuildProjectContextParams {
  readonly program: ts.Program;
  readonly files: ReadonlyArray<string>;
  readonly rootDir: string;
  readonly componentFiles?: ReadonlyMap<string, ComponentFiles>;
}

function logProjectContextBuilt(
  context: ProjectContext,
  durationMs: number
): void {
  const edgeCount = countEdges(
    context.importGraph as Map<string, Set<string>>
  );
  debug(
    'engine',
    `ProjectContext built in ${durationMs.toFixed(2)}ms` +
      ` — ${context.projectFiles.size} files, ${edgeCount} import edges,` +
      ` ${context.barrelFiles.size} barrels, ${context.externalDeps.size} files with ext deps,` +
      ` ${context.componentGraph.size} components, ${context.templateToComponent.size} template↔component links,` +
      ` ${context.ngModuleMap.size} NgModules/standalone, ${context.standaloneComponents.size} standalone`
  );
}

export function buildProjectContext(
  params: BuildProjectContextParams
): ProjectContext {
  const start = performance.now();
  const { program, files, rootDir, componentFiles } = params;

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

  const context: ProjectContext = {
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

  logProjectContextBuilt(context, performance.now() - start);
  return context;
}
