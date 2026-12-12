import pc from 'picocolors';
import { fgRgb, italicFgRgb } from './terminal-theme.js';

const SYNTAX_RGB = {
  comment: '125;133;144',
  string: '134;239;172',
  keyword: '192;132;252',
  call: '96;165;250',
  decorator: '192;132;252',
  number: '251;191;36',
  operator: '251;146;60',
  tag: '96;165;250',
  attribute: '251;191;36',
  interpolation: '192;132;252',
} as const;

const TS_KEYWORDS = new Set([
  'as',
  'async',
  'await',
  'break',
  'case',
  'catch',
  'class',
  'const',
  'continue',
  'default',
  'delete',
  'do',
  'else',
  'enum',
  'export',
  'extends',
  'false',
  'finally',
  'for',
  'from',
  'function',
  'if',
  'implements',
  'import',
  'in',
  'instanceof',
  'interface',
  'let',
  'new',
  'null',
  'of',
  'private',
  'protected',
  'public',
  'readonly',
  'return',
  'static',
  'super',
  'switch',
  'this',
  'throw',
  'true',
  'try',
  'type',
  'typeof',
  'undefined',
  'var',
  'void',
  'while',
]);

const TS_TOKEN_RE =
  /(?<comment>\/\/.*|\/\*.*?\*\/)|(?<string>'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`)|(?<decorator>@[A-Za-z_]\w*)|(?<number>\b\d+(?:\.\d+)?\b)|(?<operator>=>|===|!==|<=|>=|&&|\|\|)|(?<call>\b[A-Za-z_$]\w*)(?=\s*\()|(?<ident>\b[A-Za-z_$]\w*\b)/g;

const HTML_TOKEN_RE =
  /(?<comment><!--.*?-->)|(?<interpolation>\{\{.*?\}\})|(?<string>'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")|(?<tag><\/?[A-Za-z][\w-]*|\/?>)|(?<attribute>\[?\(?[A-Za-z_@*][\w.-]*\)?\]?)(?==)/g;

function paintTsMatch(
  match: string,
  groups: Record<string, string | undefined>
): string {
  if (groups.comment) return italicFgRgb(SYNTAX_RGB.comment, match);
  if (groups.string) return fgRgb(SYNTAX_RGB.string, match);
  if (groups.decorator) return fgRgb(SYNTAX_RGB.decorator, match);
  if (groups.number) return fgRgb(SYNTAX_RGB.number, match);
  if (groups.operator) return fgRgb(SYNTAX_RGB.operator, match);
  if (groups.call) {
    const color = TS_KEYWORDS.has(match) ? SYNTAX_RGB.keyword : SYNTAX_RGB.call;
    return fgRgb(color, match);
  }
  if (groups.ident && TS_KEYWORDS.has(match)) {
    return fgRgb(SYNTAX_RGB.keyword, match);
  }
  return match;
}

function paintHtmlMatch(
  match: string,
  groups: Record<string, string | undefined>
): string {
  if (groups.comment) return italicFgRgb(SYNTAX_RGB.comment, match);
  if (groups.interpolation) return fgRgb(SYNTAX_RGB.interpolation, match);
  if (groups.string) return fgRgb(SYNTAX_RGB.string, match);
  if (groups.tag) return fgRgb(SYNTAX_RGB.tag, match);
  if (groups.attribute) return fgRgb(SYNTAX_RGB.attribute, match);
  return match;
}

export function highlightCodeLine(line: string, isHtml: boolean): string {
  if (!pc.isColorSupported || line.length === 0) return line;

  const pattern = isHtml ? HTML_TOKEN_RE : TS_TOKEN_RE;
  const painter = isHtml ? paintHtmlMatch : paintTsMatch;

  return line.replace(pattern, (...args) => {
    const match = String(args[0]);
    const groups = args[args.length - 1] as Record<string, string | undefined>;
    return painter(match, groups);
  });
}
