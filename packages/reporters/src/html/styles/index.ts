import { CHARTS_AND_THEME_CSS } from './charts-and-theme.js';
import { ISSUES_AND_SOURCE_CSS } from './code-viewer.js';
import { CONTROLS_AND_FILES_CSS } from './controls.js';
import { SUMMARY_AND_RULES_CSS } from './summary.js';
import { TOKENS_AND_LAYOUT_CSS } from './tokens.js';

export function buildStyles(): string {
  return (
    TOKENS_AND_LAYOUT_CSS +
    SUMMARY_AND_RULES_CSS +
    CONTROLS_AND_FILES_CSS +
    ISSUES_AND_SOURCE_CSS +
    CHARTS_AND_THEME_CSS
  );
}
