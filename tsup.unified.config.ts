import { defineConfig, type Options } from 'tsup';
import { createConfig } from './tsup.config.js';

const sharedOptions: Options = {
  tsconfig: 'tsconfig.unified.json',
  outDir: 'dist',
  clean: false,
  dts: {
    resolve: true,
  },
  noExternal: [/^@ngcompass\//, /^ngcompass$/],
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
]);
