import type { ConfigIssue } from '../../../../core/index.js';
import { VALID_RULE_SEVERITIES } from '../constants.js';
import { MESSAGES } from '../messages.js';
import type { ConfigBlockValidation } from '../../models/index.js';
import type { ValidatedConfig } from '../../validation/schema.js';

function hasExtendsSource(extendsField: ValidatedConfig['extends']): boolean {
  if (Array.isArray(extendsField)) return extendsField.length > 0;
  return Boolean(extendsField);
}

function validateRuleEntry(
  ruleName: string,
  ruleConfig: unknown,
  basePath: (string | number)[]
): ConfigIssue | null {
  if (!ruleName || ruleName.trim() === '') {
    return { ...MESSAGES.EMPTY_RULE_NAME, path: [...basePath, 'rules'] };
  }

  if (typeof ruleConfig !== 'object' || ruleConfig === null) {
    return null;
  }

  const { severity } = ruleConfig as { severity?: string };
  if (severity && !VALID_RULE_SEVERITIES.includes(severity)) {
    return {
      ...MESSAGES.INVALID_RULE_SEVERITY(ruleName, severity),
      path: [...basePath, 'rules', ruleName, 'severity'],
    };
  }

  return null;
}

export function validateRules(
  config: ValidatedConfig,
  basePath: (string | number)[] = []
): ConfigBlockValidation {
  const issues: ConfigIssue[] = [];
  const ruleEntries = Object.entries(config.rules ?? {});

  if (ruleEntries.length === 0 && !hasExtendsSource(config.extends)) {
    issues.push({
      ...MESSAGES.NO_RULES_CONFIGURED,
      path: [...basePath, 'rules'],
    });
  }

  for (const [ruleName, ruleConfig] of ruleEntries) {
    const issue = validateRuleEntry(ruleName, ruleConfig, basePath);
    if (issue) issues.push(issue);
  }

  return { issues };
}
