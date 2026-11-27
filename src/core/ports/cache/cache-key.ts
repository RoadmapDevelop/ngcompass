export interface CacheKeyContext {
  readonly toolVersion: string;

  readonly schemaVersion: string;

  readonly ruleRegistryHash: string;

  readonly parserVersion: string;

  readonly platform: string;

  readonly frameworkAdapterId?: string;

  readonly frameworkAdapterVersion?: string;

  readonly projectId?: string;

  readonly projectConfigHash?: string;
}

export interface CacheKeyContextOptions {
  readonly frameworkAdapterId?: string;
  readonly frameworkAdapterVersion?: string;
  readonly projectId?: string;
  readonly projectConfigHash?: string;
  readonly parserVersion?: string;
}
