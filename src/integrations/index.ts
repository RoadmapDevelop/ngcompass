/**
 * @fileoverview External analyzer & migration integration contracts (ARC-32 scaffold).
 */
export interface ExternalAnalyzerProvider {
  readonly id: string;
  readonly displayName: string;
}

export const INTEGRATIONS_MODULE_ID = 'ngcompass/integrations' as const;
