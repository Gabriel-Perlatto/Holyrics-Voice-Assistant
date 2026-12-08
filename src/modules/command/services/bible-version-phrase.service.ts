import { Injectable } from '@nestjs/common';
import type { BibleVersion } from '../../bible/interfaces/bible-content.interface';

export interface SpokenBibleVersion {
  version: BibleVersion;
  /** A transcrição sem o trecho que pede a versão. */
  remainder: string;
}

const LETTER_NAMES: Record<string, string> = {
  a: 'a', b: 'be', c: 'ce', d: 'de', e: 'e', f: 'efe', g: 'ge', h: 'aga',
  i: 'i', j: 'jota', k: 'ca', l: 'ele', m: 'eme', n: 'ene', o: 'o', p: 'pe',
  q: 'que', r: 'erre', s: 'esse', t: 'te', u: 'u', v: 've', w: 'dablio',
  x: 'xis', y: 'ipsilon', z: 'ze',
};

interface Alias {
  words: string;
  version: BibleVersion;
  /** Apelidos curtos ("linguagem de hoje") não valem apenas com "na". */
  short: boolean;
}

/**
 * Reconhece pedidos de versão como "versão NVI", "muda para a NAA" ou
 * "João 3:16 na NVI". O nome da versão sozinho nunca basta.
 */
@Injectable()
export class BibleVersionPhraseService {
  detect(
    transcription: string,
    versions: BibleVersion[],
  ): SpokenBibleVersion | null {
    const words = [...transcription.matchAll(/[\p{L}\p{N}]+/gu)];
    const text = words.map((word) => this.normalize(word[0])).join(' ');

    for (const alias of this.buildAliases(versions)) {
      const match = this.findPhrase(text, alias);

      if (!match || /\b(nao|sem)\b/.test(text.slice(0, match.index))) {
        continue;
      }

      const first = this.countWords(text.slice(0, match.index));
      const last = first + this.countWords(match[0]) - 1;
      const start = words[first].index;
      const end = words[last].index + words[last][0].length;

      return {
        version: alias.version,
        remainder: `${transcription.slice(0, start)}${transcription.slice(end)}`.trim(),
      };
    }

    return null;
  }

  private findPhrase(text: string, alias: Alias): RegExpExecArray | null {
    const lead = '(?:(?:na|a|para a|para|pra a|pra) )?';
    const request =
      '(?:(?:versao|traducao)(?: (?:para|pra|da))?(?: a)?' +
      '|(?:muda|mude|mudar|troca|troque|trocar) (?:para|pra)(?: a)?)';
    const prefix = alias.short
      ? `${lead}${request}`
      : `(?:${lead}${request}|na)`;

    return new RegExp(`(?<![a-z0-9])${prefix} ${alias.words}(?![a-z0-9])`).exec(
      text,
    );
  }

  /** Mais longos primeiro, para "revista e corrigida" vencer "corrigida". */
  private buildAliases(versions: BibleVersion[]): Alias[] {
    const aliases = new Map<string, Alias>();
    const add = (value: string, version: BibleVersion, short: boolean) => {
      const words = this.normalize(value);

      // A primeira versão da lista (idioma configurado) vence empates.
      if (words && !aliases.has(words)) {
        aliases.set(words, { words, version, short });
      }
    };

    for (const version of versions) {
      const abbreviation = this.normalize(
        version.abbreviation.replace(/\(.*\)/, ''),
      );
      const name = this.normalize(version.name);
      const letters = [...abbreviation.replace(/ /g, '')];

      add(abbreviation, version, false);
      add(letters.join(' '), version, false);
      add(
        letters.map((letter) => LETTER_NAMES[letter] ?? letter).join(' '),
        version,
        false,
      );
      add(name, version, false);
      version.aliases.forEach((alias) => add(alias, version, false));
      add(name.replace(/^almeida /, ''), version, true);
      add(
        name.replace(/^(?:nova )?(?:versao|traducao)(?: na| em)? /, ''),
        version,
        true,
      );
    }

    return [...aliases.values()].sort(
      (left, right) => right.words.length - left.words.length,
    );
  }

  private countWords(value: string): number {
    return value.split(' ').filter(Boolean).length;
  }

  private normalize(value: string): string {
    return value
      .toLocaleLowerCase('pt-BR')
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }
}
