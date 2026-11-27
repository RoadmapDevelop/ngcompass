import { createConfig } from '../../tsup.config.js';

export default createConfig({
  entry: {
    index: 'src/index.ts',
  },
  dts: true,
});
