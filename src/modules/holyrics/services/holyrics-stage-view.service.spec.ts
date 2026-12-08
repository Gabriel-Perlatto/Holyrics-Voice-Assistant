import { RealtimeEventType } from '../../realtime/enums/realtime-event-type.enum';
import type { RealtimeService } from '../../realtime/services/realtime.service';
import type { SettingsService } from '../../settings/services/settings.service';
import type { HttpFetch } from '../providers/http-client.provider';
import { HolyricsStageViewService } from './holyrics-stage-view.service';

/** Mesmo formato de marcação que o plugin usa para um versículo. */
const verse = {
  type: 'BIBLE',
  header: '<desc>Salmos 23:3</desc>',
  text:
    '<ctt>Primeira linha &amp; segunda.</ctt>&nbsp; &nbsp; ' +
    "<span style='font-size:50%; white-space: nowrap'>(NVI)</span>" +
    "<span style='visibility:hidden;display:none' id='text-force-update_0'></span>",
};

describe('HolyricsStageViewService', () => {
  const create = (host = '127.0.0.1') => {
    let map: Record<string, unknown> | null = verse;
    const realtime = { emit: jest.fn() } as unknown as jest.Mocked<RealtimeService>;
    const fetch = jest.fn(async () => {
      if (!map) {
        throw new Error('ECONNREFUSED');
      }

      return { ok: true, json: async () => ({ map }) };
    });
    const service = new HolyricsStageViewService(
      {
        getSettings: () => ({
          holyricsConnectionMode: 'local',
          holyricsHost: host,
        }),
      } as unknown as SettingsService,
      realtime,
      fetch as unknown as HttpFetch,
    );
    const show = async (next: Record<string, unknown> | null) => {
      map = next;
      await service.refresh();
      return service.getStatus();
    };

    return { service, realtime, fetch, show };
  };

  it('converte o versículo do telão em texto puro', async () => {
    const { show, fetch } = create();

    await expect(show(verse)).resolves.toEqual({
      available: true,
      content: {
        reference: 'Salmos 23:3',
        text: 'Primeira linha & segunda.',
        version: 'NVI',
      },
    });
    expect(fetch).toHaveBeenCalledWith(
      'http://127.0.0.1:8080/stage-view/text.json?html_type=0',
      expect.anything(),
    );
  });

  it('mantém as quebras de linha de uma música', async () => {
    const status = await create().show({
      type: 'MUSIC',
      text: 'Linha um<br>Linha dois',
    });

    expect(status.content).toEqual({
      reference: null,
      text: 'Linha um\nLinha dois',
      version: null,
    });
  });

  it('avisa somente quando o texto muda', async () => {
    const { show, realtime } = create();

    await show(verse);
    await show(verse);

    expect(realtime.emit).toHaveBeenCalledTimes(1);
    expect(realtime.emit).toHaveBeenCalledWith(
      RealtimeEventType.SCREEN_TEXT_CHANGED,
      expect.objectContaining({ available: true }),
    );
  });

  it('distingue telão sem texto de plugin indisponível', async () => {
    const { show } = create();

    await expect(show({ type: 'TEXT', text: '' })).resolves.toEqual({
      available: true,
      content: null,
    });
    await expect(show(null)).resolves.toEqual({
      available: false,
      content: null,
    });
    await expect(
      show({ is_error: '_true', text: 'Procurando Servidor...' }),
    ).resolves.toEqual({ available: false, content: null });
  });

  it('não consulta nada sem Holyrics configurado', async () => {
    const { show, fetch } = create('');

    await show(verse);

    expect(fetch).not.toHaveBeenCalled();
  });
});
