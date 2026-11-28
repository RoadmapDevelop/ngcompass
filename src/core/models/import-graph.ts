export interface ImportGraphResult {
  readonly importGraph: ReadonlyMap<string, ReadonlySet<string>>;
  readonly projectFiles: ReadonlySet<string>;
  readonly rootDir: string;
}
