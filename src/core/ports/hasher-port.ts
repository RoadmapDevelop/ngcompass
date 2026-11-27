export interface HasherPort {
  init(): Promise<void>;
  computeHash(content: string | Uint8Array): string;
}
