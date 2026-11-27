import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Options } from 'tsup';
import UnpluginSWC from 'unplugin-swc';

const isProduction = process.env.NODE_ENV === 'production';
const isBenchmark = process.env.BENCHMARK === 'true';

const swcConfigPath = join(process.cwd(), '.swcrc');
const swcConfig = existsSync(swcConfigPath)
  ? JSON.parse(readFileSync(swcConfigPath, 'utf-8'))
  : {
      jsc: {
        parser: {
          syntax: 'typescript',
          decorators: true,
          dynamicImport: true,
        },
        transform: {
          legacyDecorator: true,
          decoratorMetadata: true,
        },
        target: 'es2022',
      },
      module: {
        type: 'es6',
      },
    };

function baseOptions(overrides: Options): Options {
  return {
    format: ['cjs', 'esm'],
    dts: {
      resolve: true,
    },
    splitting: false,
    sourcemap: !isProduction,
    clean: false,
    treeshake: true,
    minify: false,
    target: 'node18',
    outDir: 'dist',
    esbuildPlugins: [
      UnpluginSWC.esbuild({
        jsc: swcConfig.jsc,
        module: swcConfig.module,
      }),
    ],
    skipNodeModulesBundle: true,
    platform: 'node',
    shims: false,
    ...(isBenchmark && {
      metafile: true,
      onSuccess: 'echo "Build completed successfully"',
    }),
    ...overrides,
  };
}

export default defineConfig([
  baseOptions({
    clean: true,
    entry: {
      index: 'src/index.ts',
      node: 'src/application/node-api.ts',
      rules: 'src/rules/index.ts',
      reporters: 'src/reporters/index.ts',
      testing: 'src/testing/index.ts',
    },
  }),
  baseOptions({
    format: ['esm'],
    dts: false,
    entry: {
      cli: 'src/cli/bin.ts',
    },
    banner: {
      js: '#!/usr/bin/env node',
    },
  }),
  baseOptions({
    format: ['esm'],
    dts: false,
    entry: {
      'execution-worker': 'src/application/workers/execution-worker.ts',
      'type-aware-worker': 'src/application/workers/type-aware-worker.ts',
    },
  }),
]);
