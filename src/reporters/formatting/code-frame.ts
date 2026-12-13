import type { FileSystemPort } from '../../core/index.js';
import type { SourceReader } from '../models/index.js';
import { highlightCodeLine } from './syntax-highlight.js';
import {
  paintActiveRowBackground,
  paintBorder,
  paintCarets,
  paintLineNumber,
  resolveFrameWidth,
  stripAnsi,
} from './terminal-theme.js';

const LINES_ABOVE = 2;
const LINES_BELOW = 1;
const TAB_SPACES = '  ';
const GUTTER_LEFT_INACTIVE = '    ';
const GUTTER_LEFT_ACTIVE = '  > ';
const GUTTER_GAP = '   ';

const sourceCache = new Map<string, string[]>();

export interface CodeFrameTarget {
  readonly line: number;
  readonly column: number;
  readonly filePath?: string;
  readonly severity?: 'error' | 'warn';
  readonly width?: number;
}

interface FrameLayout {
  readonly innerWidth: number;
  readonly numWidth: number;
  readonly isHtml: boolean;
  readonly isError: boolean;
}

export function createCachedSourceReader(
  readTextSync: (filePath: string) => string | undefined
): SourceReader {
  const localCache = new Map<string, string[]>();
  return {
    readLines(filePath: string): string[] {
      const cached = localCache.get(filePath);
      if (cached !== undefined) return cached;
      try {
        const content = readTextSync(filePath);
        const lines = content !== undefined ? content.split(/\r?\n/) : [];
        localCache.set(filePath, lines);
        return lines;
      } catch {
        localCache.set(filePath, []);
        return [];
      }
    },
  };
}

export function createFileSystemSourceReader(
  fsPort: FileSystemPort
): SourceReader {
  if (!fsPort.readFileSync) return defaultSourceReader;
  return createCachedSourceReader((filePath) => fsPort.readFileSync!(filePath));
}

export function createMapSourceReader(
  sources: ReadonlyMap<string, string>
): SourceReader {
  return createCachedSourceReader((filePath) => sources.get(filePath));
}

export function readSourceLines(
  filePath: string,
  reader: SourceReader = defaultSourceReader
): string[] {
  const cached = sourceCache.get(filePath);
  if (cached !== undefined) return cached;
  const lines = reader.readLines(filePath);
  sourceCache.set(filePath, lines);
  return lines;
}

export function clearSourceCache(): void {
  sourceCache.clear();
}

export const defaultSourceReader: SourceReader = {
  readLines: () => [],
};

function expandTabs(line: string): string {
  return line.replace(/\t/g, TAB_SPACES);
}

function padRowContent(content: string, innerWidth: number): string {
  const visibleLen = stripAnsi(content).length;
  const padCount = Math.max(0, innerWidth - visibleLen);
  return `${content}${' '.repeat(padCount)}`;
}

function wrapInBorder(content: string, innerWidth: number): string {
  const padded = padRowContent(content, innerWidth);
  return `${paintBorder('│')}${padded}${paintBorder('│')}`;
}

interface CodeRowInput {
  readonly lineNo: number;
  readonly rawLine: string;
  readonly isActive: boolean;
}

function formatCodeRow(input: CodeRowInput, layout: FrameLayout): string {
  const expanded = expandTabs(input.rawLine);
  const numText = String(input.lineNo).padStart(layout.numWidth, ' ');
  const prefix = input.isActive
    ? paintLineNumber(`${GUTTER_LEFT_ACTIVE}${numText}`, true, layout.isError)
    : paintLineNumber(
        `${GUTTER_LEFT_INACTIVE}${numText}`,
        false,
        layout.isError
      );
  const code = highlightCodeLine(expanded, layout.isHtml);
  const row = `${prefix}${GUTTER_GAP}${code}`;

  if (!input.isActive) return wrapInBorder(row, layout.innerWidth);

  const tinted = paintActiveRowBackground(
    padRowContent(row, layout.innerWidth),
    layout.isError
  );
  return `${paintBorder('│')}${tinted}${paintBorder('│')}`;
}

function formatCaretRow(
  rawLine: string,
  targetColumn: number,
  layout: FrameLayout
): string {
  const expanded = expandTabs(rawLine);
  const trimmed = expanded.trimEnd();
  const firstNonSpace = expanded.search(/\S/);
  const startOffset =
    firstNonSpace === -1 ? Math.max(0, targetColumn - 1) : firstNonSpace;
  const caretLength = Math.max(1, trimmed.length - startOffset);
  const gutterWidth =
    GUTTER_LEFT_INACTIVE.length + layout.numWidth + GUTTER_GAP.length;
  const indent = ' '.repeat(gutterWidth + startOffset);
  const carets = paintCarets('^'.repeat(caretLength), layout.isError);

  return wrapInBorder(`${indent}${carets}`, layout.innerWidth);
}

export function renderCodeFrame(
  lines: string[],
  target: CodeFrameTarget
): string[] {
  if (lines.length === 0 || target.line < 1 || target.line > lines.length) {
    return [];
  }

  const startLine = Math.max(1, target.line - LINES_ABOVE);
  const endLine = Math.min(lines.length, target.line + LINES_BELOW);
  const frameWidth = resolveFrameWidth(target.width);
  const layout: FrameLayout = {
    innerWidth: Math.max(10, frameWidth - 2),
    numWidth: Math.max(2, String(endLine).length),
    isHtml: target.filePath?.toLowerCase().endsWith('.html') ?? false,
    isError: target.severity !== 'warn',
  };

  const rendered: string[] = [
    paintBorder(`╭${'─'.repeat(layout.innerWidth)}╮`),
  ];

  for (let lineNo = startLine; lineNo <= endLine; lineNo++) {
    const rawLine = lines[lineNo - 1] ?? '';
    const isActive = lineNo === target.line;
    rendered.push(formatCodeRow({ lineNo, rawLine, isActive }, layout));
    if (isActive) {
      rendered.push(formatCaretRow(rawLine, target.column, layout));
    }
  }

  rendered.push(paintBorder(`╰${'─'.repeat(layout.innerWidth)}╯`));
  return rendered;
}
