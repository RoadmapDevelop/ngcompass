export type * from './models/ast-node.js';
export type * from './models/class-node.js';
export type * from './models/metadata-value.js';
export type * from './models/parse-result.js';
export type * from './models/stream-node.js';
export type * from './models/template-analysis.js';
export type * from './models/template-node.js';
export type * from './models/ts-node.js';
export { ChangeDetectionStrategy } from './models/component-metadata.js';
export type { ComponentMetadata } from './models/component-metadata.js';

export * from './ast/index.js';
export * from './analyzers/index.js';
export * from './node-streams.js';
export * from './parsers/index.js';
export * from './providers/index.js';
export { createAnalysisContext } from './context/analysis-context.js';
export { walkProgram } from './visitor.js';
