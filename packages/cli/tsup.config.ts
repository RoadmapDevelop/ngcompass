import { createConfig } from '../../tsup.config.js';

export default createConfig({
  entry: {
    index: 'src/index.ts',
    cli: 'src/bin/ngcompass.ts',
    'execution-worker': 'src/workers/execution-worker.ts',
    'type-aware-worker': 'src/workers/type-aware-worker.ts',
  },
  banner: {
    js: '#!/usr/bin/env node',
  },
});
