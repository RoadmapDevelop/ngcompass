import { defu } from 'defu';
import type {
  AstCache,
  ConfigIssue,
  ConfigValidationResult,
} from '../../../core/index.js';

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

export interface ConfigSourceContext {
  readonly filePath?: string;
  readonly fileContent?: string;
  readonly astCache?: AstCache;
  readonly contentHash?: string;
}

interface BlockValidationOptions extends ConfigSourceContext {
  readonly config: unknown;
  readonly context: ValidationContext;
  readonly basePath?: (string | number)[];
}

interface BlockValidationResult {
  readonly issues: ConfigIssue[];
  readonly validated?: ValidatedConfig;
}

interface SemanticCheckInput {
  readonly validated: ValidatedConfig;
  readonly config: unknown;
  readonly context: ValidationContext;
  readonly basePath: (string | number)[];
  readonly filePath?: string;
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

function buildSemanticChecks(input: SemanticCheckInput): CheckDescriptor[] {
  const { validated, config, context, basePath } = input;
  return [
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
}

function runSemanticChecks(input: SemanticCheckInput): ConfigIssue[] {
  const allIssues: ConfigIssue[] = [];
  for (const check of buildSemanticChecks(input)) {
    try {
      allIssues.push(...check.run());
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      allIssues.push({
        code: VALIDATION_ERROR_CODES.CHECK_FAILED,
        message: `Check "${check.name}" encountered an unexpected error: ${message}`,
        path: input.basePath,
        severity: 'error' as const,
        file: input.filePath,
      });
    }
  }
  return allIssues;
}

async function validateBlock(
  options: BlockValidationOptions
): Promise<BlockValidationResult> {
  const basePath = options.basePath ?? [];
  const { issues: schemaIssues, validated, success } = parseSchema(
    options.config,
    basePath,
    options.filePath
  );
  const semanticIssues = runSemanticChecks({
    validated,
    config: options.config,
    context: options.context,
    basePath,
    filePath: options.filePath,
  });
  const allIssues = [...schemaIssues, ...semanticIssues];

  if (options.filePath) {
    await attachIssueFileLocations(allIssues, {
      filePath: options.filePath,
      fileContent: options.fileContent,
      astCache: options.astCache,
      contentHash: options.contentHash,
    });
  }

  return { issues: allIssues, validated: success ? validated : undefined };
}

async function validateProfileConfiguration(
  rawConfig: unknown,
  baseOptions: Omit<BlockValidationOptions, 'config'>,
  availableProfiles: Record<string, unknown>
): Promise<ConfigValidationResult> {
  const profile = baseOptions.context.profile!;
  const profileConfig = availableProfiles[profile];
  if (!profileConfig) {
    return buildProfileNotFoundResult(
      profile,
      availableProfiles,
      baseOptions.filePath
    );
  }

  const baseResult = await validateBlock({ ...baseOptions, config: rawConfig });
  const merged = defu(
    profileConfig as Record<string, unknown>,
    rawConfig as Record<string, unknown>
  );
  const profileResult = await validateBlock({
    ...baseOptions,
    config: merged,
    basePath: ['profiles', profile],
  });

  return buildValidationResult(
    [...baseResult.issues, ...profileResult.issues],
    profileResult.validated
  );
}

export async function validateConfiguration(
  rawConfig: unknown,
  context: ValidationContext = createDefaultContext(),
  source: ConfigSourceContext = {}
): Promise<ConfigValidationResult> {
  const baseOptions: Omit<BlockValidationOptions, 'config'> = {
    context,
    ...source,
  };

  if (context.profile) {
    const availableProfiles = resolveConfigProfiles(rawConfig);
    return validateProfileConfiguration(
      rawConfig,
      baseOptions,
      availableProfiles
    );
  }

  const { issues, validated } = await validateBlock({
    ...baseOptions,
    config: rawConfig,
  });
  return buildValidationResult(issues, validated);
}
