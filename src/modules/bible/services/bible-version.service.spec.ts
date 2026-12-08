import { NotFoundException } from '@nestjs/common';
import type { HolyricsBibleVersionList } from '../../holyrics/interfaces/holyrics-bible-projection.interface';
import type { HolyricsBibleProjectionService } from '../../holyrics/services/holyrics-bible-projection.service';
import { RealtimeEventType } from '../../realtime/enums/realtime-event-type.enum';
import type { RealtimeService } from '../../realtime/services/realtime.service';
import { LocalBibleContentProvider } from '../providers/local-bible-content.provider';
import { BibleContextService } from './bible-context.service';
import { BibleVersionService } from './bible-version.service';
import { createVersionSettings } from './version-settings.fixture';

const installed: HolyricsBibleVersionList = {
  ok: true,
  items: [
    { key: 'en_kjv', version: 'en_kjv', title: 'King James Version', language: 'en' },
    { key: 'pt_acf', version: 'pt_acf', title: 'Almeida Corrigida Fiel', language: 'pt' },
    { key: 'pt_nvi', version: 'pt_nvi', title: 'Nova Versão Internacional', language: 'pt' },
    { key: '#shortcut Jovens', version: 'pt_nvi', title: 'Jovens', language: 'pt' },
  ],
};

describe('BibleVersionService', () => {
  const create = ({
    list = installed as HolyricsBibleVersionList,
    showingVerse = true,
    saved = null as string | null,
  } = {}) => {
    const context = new BibleContextService();
    const settings = createVersionSettings(saved);
    const realtime = { emit: jest.fn() } as unknown as jest.Mocked<RealtimeService>;
    const projection = {
      listVersions: jest.fn(async () => list),
      isShowingVerse: jest.fn(async () => showingVerse),
      project: jest.fn(async () => ({ delivery: 'holyrics' })),
    } as unknown as jest.Mocked<HolyricsBibleProjectionService>;
    const service = new BibleVersionService(
      new LocalBibleContentProvider(),
      context,
      settings,
      realtime,
      projection,
    );
    const showPassage = () =>
      context.selectPassage({
        versionId: context.getContext().versionId,
        bookId: 'joao',
        chapter: 3,
        verse: 16,
      });

    return { service, context, settings, realtime, projection, showPassage };
  };

  it('lista as versões do Holyrics e mostra só o idioma configurado', async () => {
    const catalog = await create().service.getCatalog();

    expect(catalog.source).toBe('holyrics');
    expect(catalog.items.map(({ id }) => id)).toEqual(['pt_acf', 'pt_nvi']);
    expect(catalog.available.map(({ id }) => id)).toEqual([
      'pt_acf',
      'pt_nvi',
      'en_kjv',
    ]);
    expect(catalog.items[1]).toMatchObject({
      abbreviation: 'NVI',
      holyricsVersion: 'pt_nvi',
      aliases: ['Jovens'],
    });
  });

  it('usa a lista padrão e informa o motivo quando o Holyrics falha', async () => {
    const { service } = create({ list: { ok: false, reason: 'Sem permissão.' } });

    const catalog = await service.getCatalog();

    expect(catalog.source).toBe('local-fallback');
    expect(catalog.warning).toBe('Sem permissão.');
    expect(service.current().holyricsVersion).toBe('NVI');
  });

  it('começa na NVI instalada e restaura a escolha salva', async () => {
    const fresh = create();
    await fresh.service.getCatalog();
    expect(fresh.service.current().id).toBe('pt_nvi');

    const restored = create({ saved: 'pt_acf' });
    await restored.service.getCatalog();
    expect(restored.service.current().id).toBe('pt_acf');
  });

  it('mantém a versão do Holyrics escolhida enquanto ele está fora do ar', async () => {
    const { service } = create({
      saved: 'pt_acf',
      list: { ok: false, reason: 'Fora.' },
    });
    await service.getCatalog();

    expect(service.current()).toMatchObject({
      abbreviation: 'ACF',
      holyricsVersion: 'pt_acf',
    });
  });

  it('reapresenta o versículo que está na tela na nova versão', async () => {
    const { service, settings, projection, realtime, showPassage } = create();
    await service.getCatalog();
    showPassage();

    const result = await service.change('pt_acf', 'voice');

    expect(result.delivery).toBe('holyrics');
    expect(projection.project).toHaveBeenCalledWith({
      reference: 'João 3:16',
      version: 'pt_acf',
    });
    expect(settings.getBibleVersionId()).toBe('pt_acf');
    expect(realtime.emit).toHaveBeenCalledWith(
      RealtimeEventType.BIBLE_VERSION_CHANGED,
      { versionId: 'pt_acf', version: 'ACF', source: 'voice', delivery: 'holyrics' },
    );
  });

  it('não sobrepõe o telão quando não há versículo sendo apresentado', async () => {
    const { service, projection, showPassage } = create({ showingVerse: false });
    await service.getCatalog();
    showPassage();

    const result = await service.change('pt_acf', 'manual');

    expect(result.delivery).toBe('next-passage');
    expect(projection.project).not.toHaveBeenCalled();
  });

  it('oferece somente as versões marcadas, inclusive de outro idioma', async () => {
    const { service, realtime } = create();

    const catalog = await service.setVisible(['en_kjv', 'pt_acf']);

    expect(catalog.items.map(({ id }) => id)).toEqual(['pt_acf', 'en_kjv']);
    expect(service.current().id).toBe('pt_acf');
    await expect(service.change('pt_nvi', 'manual')).rejects.toThrow(
      NotFoundException,
    );
    expect(realtime.emit).toHaveBeenCalledWith(
      RealtimeEventType.BIBLE_VERSIONS_UPDATED,
      { versionIds: ['pt_acf', 'en_kjv'] },
    );
  });

  it('exige ao menos uma versão e o Holyrics conectado', async () => {
    await expect(create().service.setVisible([])).rejects.toThrow(
      'Marque ao menos uma versão.',
    );
    await expect(
      create({ list: { ok: false, reason: 'Fora.' } }).service.setVisible([
        'nvi',
      ]),
    ).rejects.toThrow('Conecte o Holyrics');
  });

  it('rejeita versão que não existe', async () => {
    await expect(create().service.change('pt_xyz', 'manual')).rejects.toThrow(
      NotFoundException,
    );
  });
});
