export type BibleTestament = 'old' | 'new';
export type BibleDataSource = 'local-fallback';
export type BibleVersionSource = 'holyrics' | 'local-fallback';

export interface BibleVersion {
  id: string;
  name: string;
  abbreviation: string;
  /** Valor enviado ao Holyrics no parâmetro `version` de `ShowVerse`. */
  holyricsVersion: string;
  /** Nomes extras (atalhos do Holyrics) aceitos por voz. */
  aliases: string[];
  contentAvailable: false;
}

export interface BibleVersionCatalog {
  source: BibleVersionSource;
  /** Versões oferecidas no painel e por voz. */
  items: BibleVersion[];
  /** Tudo o que o Holyrics informou, inclusive as ocultas. */
  available: BibleVersion[];
  warning: string | null;
}

export interface BibleVersionChange {
  version: BibleVersion;
  delivery:
    | 'holyrics'
    | 'local-only'
    | 'failed'
    | 'next-passage'
    | 'unchanged';
}

export interface BibleBook {
  id: string;
  name: string;
  abbreviation: string;
  testament: BibleTestament;
  aliases: string[];
  chapterCount: number;
}

export interface BibleChapter {
  number: number;
  verseCount: number;
}

export interface BibleVerse {
  number: number;
}

export interface BibleContext {
  versionId: string;
  bookId: string | null;
  chapter: number | null;
  verse: number | null;
}

export interface BibleSelection {
  versionId: string;
  bookId: string;
  bookName: string;
  chapter: number;
  verse: number;
  reference: string;
}

export interface BibleSelectionResponse {
  accepted: true;
  delivery: 'holyrics' | 'local-only' | 'failed';
  deliveredToHolyrics: boolean;
  message: string;
  deliveryError: string | null;
  selection: BibleSelection;
  selectedAt: string;
}

export interface BibleCollectionResponse<T> {
  source: BibleDataSource;
  fallback: true;
  items: T[];
}

export interface BibleVersionsResponse extends BibleVersionCatalog {
  fallback: boolean;
  currentVersionId: string;
}

export interface BibleBooksResponse
  extends BibleCollectionResponse<BibleBook> {}

export interface BibleChaptersResponse
  extends BibleCollectionResponse<BibleChapter> {
  book: BibleBook;
}

export interface BibleVersesResponse
  extends BibleCollectionResponse<BibleVerse> {
  book: BibleBook;
  chapter: number;
  currentVersionId: string;
  contentAvailable: false;
}
