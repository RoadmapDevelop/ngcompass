import path from 'node:path';
import ts from 'typescript';
import {
  createMemoryFileSystemPort,
  debug,
  type AngularTypeIndex,
  type FileSystemPort,
  type ParserOptions,
  type ProjectContext,
  type TypeAwareAnalysisContext,
  type TypeAwareAnalysisContextOptions,
} from '../../../core/index.js';
import { createAnalysisContext } from '../../../languages/index.js';
import { buildProjectContext } from '../project/project-context-builder.js';
import { createAngularTypeIndex } from './angular-type-index.js';

export interface CreateTypeAwareAnalysisContextOptions
  extends TypeAwareAnalysisContextOptions {
  readonly parserOptions?: ParserOptions;
  readonly fs?: FileSystemPort;
}

const HARDENED_COMPILER_OPTIONS: ts.CompilerOptions = {
  skipLibCheck: true,
  skipDefaultLibCheck: true,
  noEmit: true,
  declaration: false,
  declarationMap: false,
  sourceMap: false,
  inlineSourceMap: false,
  incremental: false,
  composite: false,
};

const NODE_MODULES_RE = /[\\/]node_modules[\\/]/;

function tryBuildProjectContext(
  program: ts.Program | undefined,
  params: {
    readonly files: ReadonlyArray<string>;
    readonly rootDir: string;
    readonly buildProjectContext?: boolean;
  }
): ProjectContext | undefined {
  if (!program) return undefined;
  if (params.buildProjectContext === false) {
    debug(
      'engine',
      'Skipping ProjectContext build for type-checker-only chunk'
    );
    return undefined;
  }
  try {
    return buildProjectContext({
      program,
      files: params.files,
      rootDir: params.rootDir,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    debug('engine', `ProjectContext build failed (non-fatal): ${msg}`);
    return undefined;
  }
}

function initializeProgramState(
  rootDir: string,
  files: ReadonlyArray<string>,
  options: CreateTypeAwareAnalysisContextOptions
): {
  program: ts.Program | undefined;
  typeChecker: ts.TypeChecker | undefined;
  projectContext: ProjectContext | undefined;
  angularTypes: AngularTypeIndex | undefined;
} {
  debug('engine', 'Initializing Type-Aware Context (ts.createProgram)...');
  const tsStart = performance.now();
  const { program } = loadTypeScriptProgram(rootDir, files, options);

  if (program) {
    logProgramDiagnostics(program, performance.now() - tsStart);
  } else {
    debug(
      'engine',
      'Could not find tsconfig.json; TypeChecker and ProjectContext will be unavailable.'
    );
  }

  const typeChecker = program?.getTypeChecker();
  if (typeChecker) installTypeMemoization(typeChecker);

  return {
    program,
    typeChecker,
    projectContext: tryBuildProjectContext(program, {
      files,
      rootDir,
      buildProjectContext: options.buildProjectContext,
    }),
    angularTypes: createAngularTypeIndex(program),
  };
}

export function createTypeAwareAnalysisContext(
  rootDir: string,
  files: ReadonlyArray<string> = [],
  options: CreateTypeAwareAnalysisContextOptions = {}
): TypeAwareAnalysisContext {
  const baseContext = createAnalysisContext(
    rootDir,
    options.fs ?? createMemoryFileSystemPort()
  );
  const state = initializeProgramState(rootDir, files, options);

  return {
    ...baseContext,
    getTypeChecker: (_filePath: string): Promise<ts.TypeChecker | undefined> =>
      Promise.resolve(state.typeChecker),
    getProjectContext: (): ProjectContext | undefined => state.projectContext,
    getTsProgram: (): ts.Program | undefined => state.program,
    getTsSourceFile: (filePath: string): ts.SourceFile | undefined =>
      state.program?.getSourceFile(filePath),
    getAngularTypes: (): AngularTypeIndex | undefined => state.angularTypes,
    warmup: (): Promise<void> => {
      const status = state.program
        ? `ts.Program with ${state.program.getSourceFiles().length} source files`
        : 'no tsconfig found, TypeChecker unavailable';
      debug('engine', `Type-aware context ready: ${status}`);
      return Promise.resolve();
    },
    dispose: (): void => {
      state.projectContext = undefined;
      state.typeChecker = undefined;
      state.angularTypes = undefined;
      state.program = undefined;
      baseContext.dispose();
    },
  };
}

export function isTsProgramRoot(filePath: string): boolean {
  return (
    (filePath.endsWith('.ts') || filePath.endsWith('.tsx')) &&
    !filePath.endsWith('.d.ts')
  );
}

function resolveTsConfigCommandLine(
  rootDir: string,
  parserOptions: ParserOptions | undefined
): ts.ParsedCommandLine | undefined {
  const tsconfigRootDir = parserOptions?.tsconfigRootDir
    ? path.resolve(rootDir, parserOptions.tsconfigRootDir)
    : rootDir;
  const configPath = parserOptions?.project
    ? path.resolve(tsconfigRootDir, parserOptions.project)
    : ts.findConfigFile(tsconfigRootDir, ts.sys.fileExists, 'tsconfig.json');
  if (!configPath) return undefined;

  const configFile = ts.readConfigFile(configPath, ts.sys.readFile);
  return ts.parseJsonConfigFileContent(
    configFile.config,
    ts.sys,
    tsconfigRootDir
  );
}

function loadTypeScriptProgram(
  rootDir: string,
  files: ReadonlyArray<string>,
  options: CreateTypeAwareAnalysisContextOptions
): { program: ts.Program | undefined } {
  const parsedCommandLine = resolveTsConfigCommandLine(
    rootDir,
    options.parserOptions
  );
  if (!parsedCommandLine) return { program: undefined };

  const candidateRootFiles = options.programRootFiles ?? files;
  const tsFileRoots = candidateRootFiles.filter(isTsProgramRoot);
  const programRoots =
    tsFileRoots.length > 0 ? tsFileRoots : parsedCommandLine.fileNames;

  const compilerOptions: ts.CompilerOptions = {
    ...parsedCommandLine.options,
    ...HARDENED_COMPILER_OPTIONS,
  };
  const program = ts.createProgram({
    rootNames: programRoots,
    options: compilerOptions,
    host: createCachedCompilerHost(compilerOptions),
  });

  debug(
    'engine',
    `Program rootNames: ${programRoots.length} (tsconfig had ${parsedCommandLine.fileNames.length})`
  );
  return { program };
}

function createCachedCompilerHost(
  options: ts.CompilerOptions
): ts.CompilerHost {
  const host = ts.createCompilerHost(options, true);
  const resolutionCache = ts.createModuleResolutionCache(
    host.getCurrentDirectory(),
    (fileName) => host.getCanonicalFileName(fileName),
    options
  );

  host.resolveModuleNameLiterals = (
    moduleLiterals,
    containingFile,
    redirectedReference,
    resolutionOptions
  ): readonly ts.ResolvedModuleWithFailedLookupLocations[] =>
    moduleLiterals.map((literal) =>
      ts.resolveModuleName(
        literal.text,
        containingFile,
        resolutionOptions,
        host,
        resolutionCache,
        redirectedReference
      )
    );

  return host;
}

function installTypeMemoization(typeChecker: ts.TypeChecker): void {
  const typeCache = new WeakMap<ts.Node, ts.Type>();
  const resolveType = typeChecker.getTypeAtLocation.bind(typeChecker);

  typeChecker.getTypeAtLocation = (node: ts.Node): ts.Type => {
    const cached = typeCache.get(node);
    if (cached) return cached;
    const resolved = resolveType(node);
    typeCache.set(node, resolved);
    return resolved;
  };
}

function logProgramDiagnostics(program: ts.Program, elapsedMs: number): void {
  let libFiles = 0;
  let projectFiles = 0;
  for (const sourceFile of program.getSourceFiles()) {
    if (
      sourceFile.isDeclarationFile ||
      NODE_MODULES_RE.test(sourceFile.fileName)
    ) {
      libFiles++;
    } else {
      projectFiles++;
    }
  }

  const heapUsedMb = (process.memoryUsage().heapUsed / (1024 * 1024)).toFixed(0);
  debug(
    'engine',
    `Program diagnostics: ${projectFiles} project file(s), ${libFiles} lib/declaration file(s), ` +
      `built in ${elapsedMs.toFixed(0)}ms, heapUsed ${heapUsedMb}MB`
  );
}
