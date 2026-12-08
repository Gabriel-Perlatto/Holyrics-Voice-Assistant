export interface HolyricsBibleProjectionInput {
  reference: string;
  version: string;
}

export type BibleProjectionDelivery =
  | 'holyrics'
  | 'local-only'
  | 'failed';

export interface HolyricsBibleProjectionResult {
  reference: string;
  version: string;
  delivery: BibleProjectionDelivery;
  deliveredToHolyrics: boolean;
  message: string;
  error: string | null;
  attemptedAt: string;
}

/** Item de `GetBibleVersionsV2`: uma versão ou um atalho para ela. */
export interface HolyricsBibleVersionItem {
  key: string;
  version: string;
  title: string;
  language: string | null;
}

export type HolyricsBibleVersionList =
  | { ok: true; items: HolyricsBibleVersionItem[] }
  | { ok: false; reason: string };
