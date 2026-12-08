import type { BibleVersion } from '../interfaces/bible-content.interface';

/**
 * Lista usada somente quando o Holyrics não informa as versões instaladas.
 */
export const LOCAL_BIBLE_VERSIONS: BibleVersion[] = [
  {
    id: 'nvi',
    name: 'Nova Versão Internacional',
    abbreviation: 'NVI',
    holyricsVersion: 'NVI',
    aliases: [],
    contentAvailable: false,
  },
  {
    id: 'naa',
    name: 'Nova Almeida Atualizada',
    abbreviation: 'NAA',
    holyricsVersion: 'NAA',
    aliases: [],
    contentAvailable: false,
  },
  {
    id: 'acf',
    name: 'Almeida Corrigida Fiel',
    abbreviation: 'ACF',
    holyricsVersion: 'ACF',
    aliases: [],
    contentAvailable: false,
  },
  {
    id: 'arc',
    name: 'Almeida Revista e Corrigida',
    abbreviation: 'ARC',
    holyricsVersion: 'ARC',
    aliases: [],
    contentAvailable: false,
  },
];

export const DEFAULT_BIBLE_VERSION_ID = 'nvi';
