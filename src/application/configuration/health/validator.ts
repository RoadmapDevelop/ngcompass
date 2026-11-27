import { defu } from 'defu';
import type { AstCache } from '../../../core/index.js';
import type { ConfigIssue, ConfigValidationResult } from '../../../core/index.js';

import { AnalyzerConfigSchema, type ValidatedConfig } from '../validation/schema.js';
import {
  validateBaseline,
  validateCrossFields,
  validateDeprecatedFields,
  validateExtendsChain,
  validateGlobPatterns,
  validatePaths,
  validateProfiles,
  validateRules,
} from './checks/index.js';
import { createDefaultContext } from './context.js';
import type { ValidationContext } from '../models/index.js';
import {
  attachIssueFileLocations,
  buildProfileNotFoundResult,
  buildValidationResult,
  resolveConfigProfiles,
  VALIDATION_ERROR_CODES,
} from './validation-result.js';

interface BlockValidationOptions {
  readonly config: unknown;
  readonly context: ValidationContext;
  readonly basePath?: (string | number)[];
  readonly filePath?: string;
  readonly fileContent?: string;
  readonly astCache?: AstCache;
  readonly contentHash?: string;
}

interface BlockValidationResult {
  readonly issues: ConfigIssue[];
  readonly validated?: ValidatedConfig;
}

interface CheckDescriptor {
  readonly name: string;
  readonly run: () => ConfigIssue[];
}

function parseSchema(
  config: unknown,
  basePath: (string | number)[],
  filePath: string | undefined
): { issues: ConfigIssue[]; validated: ValidatedConfig; success: boolean } {
  const result = AnalyzerConfigSchema.safeParse(config);

  if (!result.success) {
    const issues: ConfigIssue[] = result.error.issues.map((issue) => ({
      code: issue.code.replace(/_/g, '-'),
      message: issue.message,
      path: [...basePath, ...issue.path] as (string | number)[],
      severity: 'error' as const,
      file: filePath,
    }));
    return { issues, validated: config as ValidatedConfig, success: false };
  }

  return { issues: [], validated: result.data, success: true };
}

function runSemanticChecks(
  validated: ValidatedConfig,
  config: unknown,
  context: ValidationContext,
  basePath: (string | number)[],
  filePath: string | undefined
): ConfigIssue[] {
  const checks: CheckDescriptor[] = [
    {
      name: 'cross-fields',
      run: () => validateCrossFields(validated, context, basePath).issues,
    },
    {
      name: 'glob-patterns',
      run: () => validateGlobPatterns(validated, basePath).issues,
    },
    {
      name: 'paths',
      run: () => validatePaths(validated, context, basePath).issues,
    },
    { name: 'rules', run: () => validateRules(validated, basePath).issues },
    {
      name: 'baseline',
      run: () => validateBaseline(validated, context, basePath).issues,
    },
    {
      name: 'extends-chain',
      run: () => validateExtendsChain(validated, basePath, context.cwd).issues,
    },
    {
      name: 'profiles',
      run: () => validateProfiles(validated, context).issues,
    },
    {
      name: 'deprecated',
      run: () => validateDeprecatedFields(config, basePath).issues,
    },
  ];

  const allIssues: ConfigIssue[] = [];
  for (const check of checks) {
    try {
      allIssues.push(...check.run());
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      allIssues.push({
        code: VALIDATION_ERROR_CODES.CHECK_FAILED,
        message: `Check "${check.name}" encountered an unexpected error: ${message}`,
        path: basePath,
        severity: 'error' as const,
        file: filePath,
      });
    }
  }
  return allIssues;
}

async function validateBlock(
  options: BlockValidationOptions
): Promise<BlockValidationResult> {
  const {
    config,
    context,
    basePath = [],
    filePath,
    fileContent,
    astCache,
    contentHash,
  } = options;

  const {
    issues: schemaIssues,
    validated,
    success,
  } = parseSchema(config, basePath, filePath);
  const semanticIssues = runSemanticChecks(
    validated,
    config,
    context,
    basePath,
    filePath
  );
  const allIssues = [...schemaIssues, ...semanticIssues];

  if (filePath) {
    await attachIssueFileLocations(
      allIssues,
      filePath,
      fileContent,
      astCache,
      contentHash
    );
  }

  return { issues: allIssues, validated: success ? validated : undefined };
}

export async function validateConfiguration(
  rawConfig: unknown,
  context: ValidationContext = createDefaultContext(),
  filePath?: string,
  fileContent?: string,
  astCache?: AstCache,
  contentHash?: string
): Promise<ConfigValidationResult> {
  const baseOptions = { context, filePath, fileContent, astCache, contentHash };
  const availableProfiles = resolveConfigProfiles(rawConfig);

  if (context.profile) {
    const profileConfig = availableProfiles[context.profile];
    if (!profileConfig) {
      return buildProfileNotFoundResult(
        context.profile,
        availableProfiles,
        filePath
      );
    }

    const baseResult = await validateBlock({
      ...baseOptions,
      config: rawConfig,
    });

    const merged = defu(
      profileConfig as Record<string, unknown>,
      rawConfig as Record<string, unknown>
    );
    const profileResult = await validateBlock({
      ...baseOptions,
      config: merged,
      basePath: ['profiles', context.profile],
    });

    return buildValidationResult(
      [...baseResult.issues, ...profileResult.issues],
      profileResult.validated
    );
  }

  const { issues, validated } = await validateBlock({
    ...baseOptions,
    config: rawConfig,
  });
  return buildValidationResult(issues, validated);
}
