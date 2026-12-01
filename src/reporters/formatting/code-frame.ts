import pc from 'picocolors';
import { codeFrameColumns } from '@babel/code-frame';
import type { FileSystemPort } from '../../core/index.js';
import type { SourceReader } from '../models/index.js';

const CONTEXT_LINES = 2;
const FRAME_PADDING = '  ';

const sourceCache = new Map<string, string[]>();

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

function highlightHtml(line: string): string {
  return pc.green(line);
}

function renderHtmlCodeFrame(
  lines: string[],
  targetLine: number,
  targetColumn: number
): string[] {
  if (targetLine < 1 || targetLine > lines.length) return [];

  const startLine = Math.max(1, targetLine - CONTEXT_LINES);
  const endLine = Math.min(lines.length, targetLine + CONTEXT_LINES);
  const gutterWidth = String(endLine).length;
  const rendered: string[] = [];

  for (let lineNo = startLine; lineNo <= endLine; lineNo++) {
    const raw = lines[lineNo - 1] ?? '';
    const active = lineNo === targetLine;
    const marker = active ? pc.red('>') : ' ';
    const gutter = String(lineNo).padStart(gutterWidth, ' ');
    const pipe = `${pc.blue(gutter)} ${pc.blue('|')}`;
    const code = highlightHtml(raw);

    rendered.push(`${FRAME_PADDING}${marker} ${pipe} ${code}`);

    if (active) {
      const trimmed = raw.trimEnd();
      const firstNonSpace = raw.search(/\S/);
      const startColumn =
        firstNonSpace === -1 ? Math.max(1, targetColumn) : firstNonSpace + 1;
      const endColumn = Math.max(startColumn, trimmed.length + 1);
      const caretPadding = ' '.repeat(Math.max(0, startColumn - 1));
      const caretLength = Math.max(1, endColumn - startColumn);
      const emptyPipe = `${' '.repeat(gutterWidth)} ${pc.blue('|')}`;
      rendered.push(
        `${FRAME_PADDING}  ${emptyPipe} ${caretPadding}${pc.red('^'.repeat(caretLength))}`
      );
    }
  }

  return rendered;
}

export interface CodeFrameTarget {
  readonly line: number;
  readonly column: number;
  readonly filePath?: string;
}

function computeColumnSpan(lineContent: string): {
  readonly startColumn: number;
  readonly endColumn: number;
} {
  const trimmed = lineContent.trimEnd();
  const firstNonSpace = lineContent.search(/\S/);
  const startColumn = firstNonSpace === -1 ? 1 : firstNonSpace + 1;
  return { startColumn, endColumn: Math.max(startColumn, trimmed.length + 1) };
}

function colorizeGutter(line: string): string {
  return line.replace(/(\s*)(\d+)(\s*\|)/, (full) => {
    const parts = /(\s*)(\d+)(\s*\|)/.exec(full);
    if (!parts) return full;
    return parts[1] + pc.blue(parts[2]) + pc.blue(parts[3]);
  });
}

function formatCodeFrameLine(line: string): string {
  const isActive = line.trimStart().startsWith('>');
  const isCaretLine = line.includes('^');
  let processed = colorizeGutter(line);

  processed = isActive
    ? processed.replace('>', pc.cyan('❯'))
    : ' ' + processed;

  if (isCaretLine) {
    processed = processed.replace(/\^+/g, (match) => pc.red(match));
  }

  processed = processed.replace(/(\/\/.*|\/\*.*?\*\/)/g, (match) =>
    pc.dim(pc.italic(pc.gray(match)))
  );

  return FRAME_PADDING + processed;
}

export function renderCodeFrame(
  lines: string[],
  target: CodeFrameTarget
): string[] {
  if (lines.length === 0) return [];

  if (target.filePath?.toLowerCase().endsWith('.html')) {
    return renderHtmlCodeFrame(lines, target.line, target.column);
  }

  const { startColumn, endColumn } = computeColumnSpan(
    lines[target.line - 1] ?? ''
  );
  const frame = codeFrameColumns(
    lines.join('\n'),
    {
      start: { line: target.line, column: startColumn },
      end: { line: target.line, column: endColumn },
    },
    {
      highlightCode: true,
      linesAbove: CONTEXT_LINES,
      linesBelow: CONTEXT_LINES,
    }
  );

  return frame.split('\n').map(formatCodeFrameLine);
}
