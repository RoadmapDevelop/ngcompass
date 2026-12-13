export interface Node {
  readonly type: string;
  readonly span?: { start: number; end: number };
  readonly start?: number;
  readonly end?: number;
}
