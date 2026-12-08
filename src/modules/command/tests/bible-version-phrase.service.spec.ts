import type { BibleVersion } from '../../bible/interfaces/bible-content.interface';
import { BibleVersionPhraseService } from '../services/bible-version-phrase.service';

const version = (
  id: string,
  name: string,
  aliases: string[] = [],
): BibleVersion => ({
  id,
  name,
  abbreviation: id.split('_')[1].toUpperCase(),
  holyricsVersion: id,
  aliases,
  contentAvailable: false,
});

const versions = [
  version('pt_acf', 'Almeida Corrigida Fiel'),
  version('pt_ara', 'Almeida Revista e Atualizada'),
  version('pt_naa', 'Nova Almeida Atualizada'),
  version('pt_ntlh', 'Nova Tradução na Linguagem de Hoje'),
  version('pt_nvi', 'Nova Versão Internacional', ['Jovens']),
];

describe('BibleVersionPhraseService', () => {
  const service = new BibleVersionPhraseService();

  it.each([
    ['versão NVI', 'pt_nvi'],
    ['Versão N.V.I.', 'pt_nvi'],
    ['versão ene vê i', 'pt_nvi'],
    ['versão internacional', 'pt_nvi'],
    ['versão Jovens', 'pt_nvi'],
    ['muda para a NAA', 'pt_naa'],
    ['na versão ARA', 'pt_ara'],
    ['versão corrigida fiel', 'pt_acf'],
    ['versão revista e atualizada', 'pt_ara'],
    ['troca pra linguagem de hoje', 'pt_ntlh'],
    ['na Nova Almeida Atualizada', 'pt_naa'],
  ])('reconhece "%s"', (input, expected) => {
    expect(service.detect(input, versions)?.version.id).toBe(expected);
  });

  it.each([
    'NVI',
    'na linguagem de hoje isso quer dizer outra coisa',
    'não é na versão NVI',
    'vamos para Atos 2',
    'ele foi para a terra e ara o campo',
    'essa é a nossa versão dos fatos',
    'na versão Almeida',
  ])('ignora "%s"', (input) => {
    expect(service.detect(input, versions)).toBeNull();
  });

  it('devolve o restante da frase sem o pedido de versão', () => {
    expect(service.detect('João 3:16 na NVI', versions)?.remainder).toBe(
      'João 3:16',
    );
  });
});
