import { printError, restoreCursor } from '../application/index.js';
import { run } from './index.js';

run().catch((err: unknown) => {
  printError('[ngcompass] Fatal error', err);
  restoreCursor();
  process.exit(1);
});
