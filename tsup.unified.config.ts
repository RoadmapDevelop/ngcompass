import { defineConfig, type Options } from 'tsup';
import { createConfig } from './tsup.config.js';

const sharedOptions: Options = {
  tsconfig: 'tsconfig.unified.json',
  outDir: 'dist',
  clean: false,
  dts: {
    resolve: true,
  },
};

export default defineConfig([
  createConfig({
    ...sharedOptions,
    clean: true,
    entry: {
      index: 'src/index.ts',
      node: 'src/application/node-api.ts',
      rules: 'src/rules/index.ts',
      reporters: 'src/reporters/index.ts',
      testing: 'src/testing/index.ts',
    },
  }),
  createConfig({
    ...sharedOptions,
    format: ['esm'],
    dts: false,
    entry: {
      cli: 'src/cli/bin.ts',
    },
    banner: {
      js: '#!/usr/bin/env node',
    },
  }),
  createConfig({
    ...sharedOptions,
    format: ['esm'],
    dts: false,
    entry: {
      'execution-worker': 'src/application/workers/execution-worker.ts',
      'type-aware-worker': 'src/application/workers/type-aware-worker.ts',
    },
  }),
]);
