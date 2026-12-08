import type { HolyricsBibleProjectionService } from '../../holyrics/services/holyrics-bible-projection.service';
import { RealtimeEventType } from '../../realtime/enums/realtime-event-type.enum';
import type { RealtimeService } from '../../realtime/services/realtime.service';
import { LocalBibleContentProvider } from '../providers/local-bible-content.provider';
import { BibleContextService } from './bible-context.service';
import { BibleScreenSyncService } from './bible-screen-sync.service';
import type { BibleVersionService } from './bible-version.service';

describe('BibleScreenSyncService', () => {
  const create = () => {
    let screen: string | null | undefined = null;
    let projectedAt: string | null = null;
    const context = new BibleContextService();
    const realtime = { emit: jest.fn() } as unknown as jest.Mocked<RealtimeService>;
    const service = new BibleScreenSyncService(
      new LocalBibleContentProvider(),
      context,
      {
        current: () => ({ id: 'pt_acf', abbreviation: 'ACF' }),
      } as unknown as BibleVersionService,
      realtime,
      {
        getPresentedVerseId: async () => screen,
        getStatus: () => (projectedAt ? { attemptedAt: projectedAt } : null),
      } as unknown as HolyricsBibleProjectionService,
    );
    const show = async (value: string | null | undefined) => {
      screen = value;
      await service.sync();
    };
    const select = (chapter: number, verse: number) =>
      context.selectPassage({
        versionId: 'pt_acf',
        bookId: 'joao',
        chapter,
        verse,
      });

    return {
      context,
      realtime,
      show,
      select,
      project: () => {
        projectedAt = new Date().toISOString();
      },
    };
  };

  it('adota o versículo escolhido no Holyrics', async () => {
    const { context, realtime, show } = create();

    await show('43003016');

    expect(context.getContext()).toMatchObject({
      bookId: 'joao',
      chapter: 3,
      verse: 16,
    });
    expect(realtime.emit).toHaveBeenCalledWith(
      RealtimeEventType.BIBLE_CHANGED,
      expect.objectContaining({ book: 'joao', verse: 16, source: 'holyrics' }),
    );
  });

  it('não repete o aviso enquanto o telão não muda', async () => {
    const { realtime, show } = create();

    await show('43003016');
    await show('43003016');

    expect(realtime.emit).toHaveBeenCalledTimes(1);
  });

  it('não volta ao versículo antigo se o contexto mudou e o telão não', async () => {
    const { context, show, select } = create();
    await show('43003016');
    select(3, 17);

    await show('43003016');

    expect(context.getContext().verse).toBe(17);
  });

  it('não anuncia o que o próprio sistema acabou de projetar', async () => {
    const { realtime, show, select } = create();
    select(3, 16);

    await show('43003016');

    expect(realtime.emit).not.toHaveBeenCalled();
  });

  it('espera quando há uma projeção em andamento', async () => {
    const { context, show, project } = create();
    project();

    await show('43003016');

    expect(context.getContext().bookId).toBeNull();
  });

  it.each([null, undefined, 'abc', '99001001', '43099001'])(
    'ignora o valor %s',
    async (value) => {
      const { realtime, show } = create();

      await show(value);

      expect(realtime.emit).not.toHaveBeenCalled();
    },
  );
});
