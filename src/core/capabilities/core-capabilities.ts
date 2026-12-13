/**
 * @fileoverview Framework-neutral core language capability tokens.
 *
 * Framework-specific tokens (such as angular.template.ast or angular.project)
 * belong in their respective framework adapter packages, never in core.
 */
import type { Program } from 'oxc-parser';
import type { StyleAst } from '../models/source-ast.js';
import type { Locator } from '../utils/locator.js';
import { defineCapability, type CapabilityToken } from './capability-token.js';

export interface SourceTextArtifact {
  readonly filePath: string;
  readonly content: string;
  readonly locator: Locator;
}

export interface TypeScriptAstArtifact {
  readonly filePath: string;
  readonly program?: Program;
  readonly sourceFile?: import('typescript').SourceFile;
}

export interface StyleAstArtifact {
  readonly filePath: string;
  readonly ast: StyleAst;
}

export const SOURCE_TEXT_CAPABILITY: CapabilityToken<SourceTextArtifact> =
  defineCapability<SourceTextArtifact>(
    'source.text',
    '1.0.0',
    'Raw UTF-8 source text and line/column locator for a workspace file.'
  );

export const TYPESCRIPT_AST_CAPABILITY: CapabilityToken<TypeScriptAstArtifact> =
  defineCapability<TypeScriptAstArtifact>(
    'typescript.ast',
    '1.0.0',
    'Parsed TypeScript/JavaScript syntax AST for a source file.'
  );

export const STYLE_AST_CAPABILITY: CapabilityToken<StyleAstArtifact> =
  defineCapability<StyleAstArtifact>(
    'style.ast',
    '1.0.0',
    'Parsed CSS/SCSS/LESS style AST for a stylesheet.'
  );

export const CORE_CAPABILITIES: readonly CapabilityToken<unknown>[] =
  Object.freeze([
    SOURCE_TEXT_CAPABILITY,
    TYPESCRIPT_AST_CAPABILITY,
    STYLE_AST_CAPABILITY,
  ]);
