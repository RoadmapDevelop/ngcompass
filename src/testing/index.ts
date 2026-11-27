/**
 * @fileoverview Public testing utilities entry point ("./testing").
 */
export {
  createMemoryCachePort,
  createMemoryFileSystemPort,
  createMemoryGitPort,
  createMemoryWorkerPort,
  createVirtualWorkspace,
} from './memory-ports.js';
export {
  createFakeFrameworkAdapter,
  type CreateFakeFrameworkAdapterOptions,
  type FakeProjectModel,
} from './fake-framework.js';
export {
  runRuleInMemory,
  type RunRuleHarnessOptions,
  type RunRuleHarnessResult,
} from './rule-harness.js';
