import process from 'node:process';
import pc from 'picocolors';

const ANSI_RE = /\x1B\[[0-?]*[ -/]*[@-~]/g;
const DEFAULT_FRAME_WIDTH = 92;
const MAX_FRAME_WIDTH = 100;
const MIN_FRAME_WIDTH = 60;

const FG_RESET = '\x1b[39m';
const BG_RESET = '\x1b[49m';
const BOLD_RESET = '\x1b[22m';
const ITALIC_RESET = '\x1b[23m';
const FULL_RESET = '\x1b[0m';

const RGB = {
  errorFg: '248;113;113',
  errorPillBg: '74;29;34',
  errorRowBg: '56;26;28',
  warnFg: '251;191;36',
  warnPillBg: '74;55;20',
  warnRowBg: '56;44;20',
  ruleFg: '139;148;158',
  borderFg: '68;76;86',
  lineNumberFg: '110;118;129',
  hintChevronFg: '96;165;250',
  hintTextFg: '156;163;175',
} as const;

export function fgRgb(rgb: string, text: string): string {
  if (!pc.isColorSupported) return text;
  return `\x1b[38;2;${rgb}m${text}${FG_RESET}`;
}

export function italicFgRgb(rgb: string, text: string): string {
  if (!pc.isColorSupported) return text;
  return `\x1b[3;38;2;${rgb}m${text}${FG_RESET}${ITALIC_RESET}`;
}

export function stripAnsi(text: string): string {
  return text.replace(ANSI_RE, '');
}

export function resolveFrameWidth(columns?: number): number {
  const raw = columns ?? process.stdout.columns ?? DEFAULT_FRAME_WIDTH;
  if (raw < MIN_FRAME_WIDTH) return Math.max(raw, 40);
  return Math.min(raw, MAX_FRAME_WIDTH);
}

export function paintSeverityBadge(isError: boolean): string {
  const label = isError ? ' ERROR ' : ' WARN ';
  if (!pc.isColorSupported) return label.trim();

  const fg = isError ? RGB.errorFg : RGB.warnFg;
  const bg = isError ? RGB.errorPillBg : RGB.warnPillBg;
  return `\x1b[1;38;2;${fg};48;2;${bg}m${label}${FULL_RESET}`;
}

export function paintLocation(text: string): string {
  if (!pc.isColorSupported) return text;
  return `\x1b[1;97m${text}${FG_RESET}${BOLD_RESET}`;
}

export function paintRuleName(text: string): string {
  return fgRgb(RGB.ruleFg, text);
}

export function paintDiagnosticMessage(text: string, isError: boolean): string {
  return fgRgb(isError ? RGB.errorFg : RGB.warnFg, text);
}

export function paintBorder(text: string): string {
  return fgRgb(RGB.borderFg, text);
}

export function paintLineNumber(
  text: string,
  isActive: boolean,
  isError: boolean
): string {
  if (!isActive) return fgRgb(RGB.lineNumberFg, text);
  return fgRgb(isError ? RGB.errorFg : RGB.warnFg, text);
}

export function paintCarets(text: string, isError: boolean): string {
  return fgRgb(isError ? RGB.errorFg : RGB.warnFg, text);
}

export function paintActiveRowBackground(
  content: string,
  isError: boolean
): string {
  if (!pc.isColorSupported) return content;
  const bg = isError ? RGB.errorRowBg : RGB.warnRowBg;
  return `\x1b[48;2;${bg}m${content}${BG_RESET}`;
}

export function paintHint(text: string): string {
  const chevron = fgRgb(RGB.hintChevronFg, '>');
  const body = fgRgb(RGB.hintTextFg, text);
  return `${chevron} ${body}`;
}
