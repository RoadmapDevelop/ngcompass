import type { RuleFailure } from '../../core/index.js';
import pc from 'picocolors';
import {
  buildFileBadge,
  buildIndexedSeparator,
} from '../formatting/blocks.js';
import { renderCodeFrame } from '../formatting/code-frame.js';
import { isErrorSeverity } from '../formatting/severity-utils.js';
import type { ReporterOutput, SourceReader } from '../models/index.js';
import { computeLocationWidth, sortedByPosition } from './grouping.js';

const TYPE_WIDTH_COMPACT = 5;
const TRAILING_PERIOD_RE = /\.$/;

interface FailureCard {
  readonly failure: RuleFailure;
  readonly index: number;
  readonly total: number;
  readonly relFilePath: string;
  readonly sourceLines: string[];
}

export interface DiagnosticRenderContext {
  readonly out: ReporterOutput;
  readonly sourceReader: SourceReader;
  readonly noRecommendation: boolean;
}

export interface RichBlocksInput {
  readonly byFile: ReadonlyMap<string, RuleFailure[]>;
  readonly sortedFilePaths: readonly string[];
  readonly total: number;
}

function buildCompactFailureLine(
  failure: RuleFailure,
  locationWidth: number,
  typeWidth: number
): string {
  const isError = isErrorSeverity(failure.severity);
  const location = `${failure.line}:${failure.column}`;
  const type = isError ? 'error' : 'warn';
  const colorFn = isError ? pc.red : pc.yellow;
  const locationPad = ' '.repeat(locationWidth - location.length);
  const typePad = ' '.repeat(typeWidth - type.length);

  return (
    `${pc.gray(location)}${locationPad}  ` +
    `${colorFn(type)}${typePad}  ` +
    `${failure.message.replace(TRAILING_PERIOD_RE, '')}  ` +
    `${pc.gray(failure.ruleName)}`
  );
}

function buildCompactRecommendationLine(
  fix: string,
  locationWidth: number,
  typeWidth: number
): string {
  const messageIndent = ' '.repeat(locationWidth + 2 + typeWidth + 2);
  return `${messageIndent}${pc.yellow('→')} ${pc.gray(fix)}`;
}

function buildCardHeader(failure: RuleFailure, filePath: string): string {
  if (isErrorSeverity(failure.severity)) {
    return buildFileBadge('FAIL', 'error', filePath);
  }

  return `${pc.bgYellow(pc.white(pc.bold(' WARN ')))} ${filePath}`;
}

function buildCardMessageLine(failure: RuleFailure): string {
  const isError = isErrorSeverity(failure.severity);
  const message = failure.message.replace(TRAILING_PERIOD_RE, '');
  const coloredMsg = isError ? pc.red(message) : pc.yellow(message);
  return `${coloredMsg}  ${pc.dim(failure.ruleName)}`;
}

function buildCardLocationLine(failure: RuleFailure, filePath: string): string {
  const loc = pc.cyan(`${filePath}:${failure.line}:${failure.column}`);
  return `${pc.cyan('❯')} ${loc}`;
}

function renderCompactFileBlock(
  filePath: string,
  failures: readonly RuleFailure[],
  ctx: DiagnosticRenderContext
): void {
  const sorted = sortedByPosition(failures);
  const locationWidth = computeLocationWidth(sorted);

  ctx.out.write(pc.underline(filePath));

  for (const failure of sorted) {
    ctx.out.write(
      buildCompactFailureLine(failure, locationWidth, TYPE_WIDTH_COMPACT)
    );

    if (failure.fix && !ctx.noRecommendation) {
      ctx.out.write(
        buildCompactRecommendationLine(
          failure.fix,
          locationWidth,
          TYPE_WIDTH_COMPACT
        )
      );
    }
  }

  ctx.out.write('');
}

export function renderCompactBlocks(
  byFile: ReadonlyMap<string, RuleFailure[]>,
  sortedFilePaths: readonly string[],
  ctx: DiagnosticRenderContext
): void {
  for (const filePath of sortedFilePaths) {
    const failures = byFile.get(filePath);
    if (!failures) continue;
    renderCompactFileBlock(filePath, failures, ctx);
  }
}

function renderCardCodeFrame(
  card: FailureCard,
  out: ReporterOutput
): void {
  if (card.sourceLines.length === 0) return;

  const frameLines = renderCodeFrame(card.sourceLines, {
    line: card.failure.line,
    column: card.failure.column,
    filePath: card.failure.filePath,
  });
  for (const line of frameLines) {
    out.write(line);
  }
}

function renderRichCard(
  card: FailureCard,
  ctx: DiagnosticRenderContext
): void {
  ctx.out.write('');
  ctx.out.write(buildIndexedSeparator(card.index, card.total));
  ctx.out.write('');
  ctx.out.write(buildCardHeader(card.failure, card.relFilePath));
  ctx.out.write(buildCardMessageLine(card.failure));
  ctx.out.write(buildCardLocationLine(card.failure, card.relFilePath));
  ctx.out.write('');
  renderCardCodeFrame(card, ctx.out);
  ctx.out.write('');
  if (card.failure.fix && !ctx.noRecommendation) {
    ctx.out.write(`${pc.gray('»')} ${pc.gray(card.failure.fix)}`);
    ctx.out.write('');
  }
}

export function renderRichBlocks(
  input: RichBlocksInput,
  ctx: DiagnosticRenderContext
): void {
  let globalIndex = 0;

  for (const filePath of input.sortedFilePaths) {
    const failures = input.byFile.get(filePath);
    if (!failures) continue;
    const sorted = sortedByPosition(failures);
    const sourceLines = ctx.sourceReader.readLines(sorted[0]?.filePath ?? '');

    for (let offset = 0; offset < sorted.length; offset++) {
      renderRichCard(
        {
          failure: sorted[offset],
          index: globalIndex + offset + 1,
          total: input.total,
          relFilePath: filePath,
          sourceLines,
        },
        ctx
      );
    }

    globalIndex += sorted.length;
  }
}
