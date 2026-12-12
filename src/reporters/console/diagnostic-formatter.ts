import type { RuleFailure } from '../../core/index.js';
import pc from 'picocolors';
import { renderCodeFrame } from '../formatting/code-frame.js';
import { isErrorSeverity } from '../formatting/severity-utils.js';
import {
  paintDiagnosticMessage,
  paintHint,
  paintLocation,
  paintRuleName,
  paintSeverityBadge,
  resolveFrameWidth,
  stripAnsi,
} from '../formatting/terminal-theme.js';
import type { ReporterOutput, SourceReader } from '../models/index.js';
import { computeLocationWidth, sortedByPosition } from './grouping.js';

const TYPE_WIDTH_COMPACT = 5;
const MIN_HEADER_GAP = 2;
const TRAILING_PERIOD_RE = /\.$/;

interface FailureCard {
  readonly failure: RuleFailure;
  readonly relFilePath: string;
  readonly sourceLines: string[];
  readonly frameWidth: number;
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

function buildCardHeader(card: FailureCard): string {
  const isError = isErrorSeverity(card.failure.severity);
  const badge = paintSeverityBadge(isError);
  const location = paintLocation(
    `${card.relFilePath}:${card.failure.line}:${card.failure.column}`
  );
  const left = `${badge} ${location}`;
  const right = paintRuleName(card.failure.ruleName);
  const gapSize = Math.max(
    MIN_HEADER_GAP,
    card.frameWidth - stripAnsi(left).length - stripAnsi(right).length
  );

  return `${left}${' '.repeat(gapSize)}${right}`;
}

function buildCardMessageLine(failure: RuleFailure): string {
  const isError = isErrorSeverity(failure.severity);
  return paintDiagnosticMessage(failure.message, isError);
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

function renderCardCodeFrame(card: FailureCard, out: ReporterOutput): void {
  if (card.sourceLines.length === 0) return;

  const isError = isErrorSeverity(card.failure.severity);
  const frameLines = renderCodeFrame(card.sourceLines, {
    line: card.failure.line,
    column: card.failure.column,
    filePath: card.failure.filePath,
    severity: isError ? 'error' : 'warn',
    width: card.frameWidth,
  });
  for (const line of frameLines) {
    out.write(line);
  }
}

function renderRichCard(card: FailureCard, ctx: DiagnosticRenderContext): void {
  ctx.out.write('');
  ctx.out.write(buildCardHeader(card));
  ctx.out.write(buildCardMessageLine(card.failure));
  renderCardCodeFrame(card, ctx.out);
  if (card.failure.fix && !ctx.noRecommendation) {
    ctx.out.write(paintHint(card.failure.fix));
  }
  ctx.out.write('');
}

export function renderRichBlocks(
  input: RichBlocksInput,
  ctx: DiagnosticRenderContext
): void {
  const frameWidth = resolveFrameWidth();

  for (const filePath of input.sortedFilePaths) {
    const failures = input.byFile.get(filePath);
    if (!failures) continue;
    const sorted = sortedByPosition(failures);
    const sourceLines = ctx.sourceReader.readLines(sorted[0]?.filePath ?? '');

    for (const failure of sorted) {
      renderRichCard(
        {
          failure,
          relFilePath: filePath,
          sourceLines,
          frameWidth,
        },
        ctx
      );
    }
  }
}
