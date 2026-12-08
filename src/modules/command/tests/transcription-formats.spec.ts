import { CommandType } from '../enums/command-type.enum';
import { PtBrCommandParser } from '../parsers/pt-br-command.parser';
import { BookNameCorrectionService } from '../services/book-name-correction.service';
import { NumberNormalizerService } from '../services/number-normalizer.service';
import { TranscriptionCorrectionService } from '../services/transcription-correction.service';

/** Texto com pontuação e algarismos, como o Whisper escreve. */
describe('formatos de transcrição', () => {
  const parser = new PtBrCommandParser();
  const numbers = new NumberNormalizerService();
  const keywords = new TranscriptionCorrectionService();
  const books = new BookNameCorrectionService();
  const parse = (input: string) =>
    parser.parseTranscription(
      books.correct(keywords.correct(numbers.normalize(input))),
    );

  it.each([
    ['Salmos 23.', 'salmos', 23, 1],
    ['salmos 3', 'salmos', 3, 1],
    ['João 3:16.', 'joao', 3, 16],
    ['Apocalipse 12, 13.', 'apocalipse', 12, 13],
    ['Abra em 1ª Coríntios 13, 4-7.', '1-corintios', 13, 4],
    ['Mateus 5, 1-12.', 'mateus', 5, 1],
  ])('entende "%s"', (input, book, chapter, verse) => {
    expect(parse(input)).toMatchObject({
      type: CommandType.BIBLE_REFERENCE,
      book,
      chapter,
      verse,
    });
  });

  it('entende comando de navegação com exclamação', () => {
    expect(parse('Próximo capítulo!').type).toBe(CommandType.NEXT_CHAPTER);
  });
});
