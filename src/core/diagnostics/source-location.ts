/**
 * @fileoverview Core immutable source location and fix contracts for diagnostics.
 */

export interface SourceLocation {
  /** File path (POSIX-normalized workspace-relative or absolute path). */
  readonly file: string;
  /** 1-based starting line number. */
  readonly line: number;
  /** 1-based starting column number. */
  readonly column: number;
  /** Optional 1-based ending line number. */
  readonly endLine?: number;
  /** Optional 1-based ending column number. */
  readonly endColumn?: number;
  /** Optional 0-based UTF-16 start offset in the source file. */
  readonly offset?: number;
  /** Optional 0-based UTF-16 end offset in the source file. */
  readonly endOffset?: number;
}

export interface RelatedLocation {
  readonly location: SourceLocation;
  readonly message: string;
}

export interface TextEdit {
  readonly file: string;
  readonly startOffset: number;
  readonly endOffset: number;
  readonly replacement: string;
}

export interface DiagnosticFix {
  readonly description: string;
  readonly edits: readonly TextEdit[];
  readonly safe: boolean;
  /** Optional human-readable fix recommendation or snippet for reporters. */
  readonly preview?: string;
}
