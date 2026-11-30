import {
  type AstCache,
  CACHE_VERSION,
  generateLocationMap,
  parseSourceFile,
  type ConfigIssue,
  type LocationMap,
} from '../../../core/index.js';
import { sha1Hex } from '../hashing.js';
import type { WritableIssue } from '../models/index.js';

export interface IssueEnrichmentSource {
  readonly fileContent: string;
  readonly filePath: string;
  readonly astCache?: AstCache;
  readonly contentHash?: string;
}

function buildVersionedCacheKey(contentHash: string): string {
  return `v${CACHE_VERSION}:${contentHash}`;
}

function buildLocationMap(fileContent: string, filePath: string): LocationMap {
  return generateLocationMap(parseSourceFile(fileContent, filePath));
}

function isLocationMap(value: unknown): value is LocationMap {
  if (!value || typeof value !== 'object') return false;

  for (const v of Object.values(value as Record<string, unknown>)) {
    return Boolean(v && typeof v === 'object' && 'line' in v && 'column' in v);
  }
  return true;
}

async function resolveLocationMap(
  source: IssueEnrichmentSource,
  contentHash: string
): Promise<LocationMap> {
  if (!source.astCache) {
    return buildLocationMap(source.fileContent, source.filePath);
  }

  const versionedKey = buildVersionedCacheKey(contentHash);
  const cachedEntry = await source.astCache.get(versionedKey);

  if (cachedEntry && isLocationMap(cachedEntry.ast)) {
    return cachedEntry.ast;
  }

  const locationMap = buildLocationMap(source.fileContent, source.filePath);
  await source.astCache.set(versionedKey, {
    filePath: source.filePath,
    ast: locationMap,
  });
  return locationMap;
}

function applyLocationsToIssues(
  issues: ConfigIssue[],
  locationMap: LocationMap,
  filePath: string
): void {
  for (const issue of issues as WritableIssue[]) {
    if (!issue.file) issue.file = filePath;

    const isAtDefaultPosition =
      (!issue.line || issue.line === 1) && Boolean(issue.path);
    if (!isAtDefaultPosition) continue;

    const pathKey = issue.path!.join('.');
    const location = locationMap[pathKey];

    if (location) {
      issue.line = location.line;
      issue.column = location.column;
    }
  }
}

export async function enrichIssueLocations(
  issues: ConfigIssue[],
  source: IssueEnrichmentSource
): Promise<void> {
  if (issues.length === 0) return;

  const hash = source.contentHash ?? sha1Hex(source.fileContent);
  const locationMap = await resolveLocationMap(source, hash);

  applyLocationsToIssues(issues, locationMap, source.filePath);
}
