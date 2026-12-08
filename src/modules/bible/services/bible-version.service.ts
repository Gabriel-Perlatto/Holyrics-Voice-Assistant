import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  OnApplicationBootstrap,
} from '@nestjs/common';
import type { HolyricsBibleVersionItem } from '../../holyrics/interfaces/holyrics-bible-projection.interface';
import { HolyricsBibleProjectionService } from '../../holyrics/services/holyrics-bible-projection.service';
import { RealtimeEventType } from '../../realtime/enums/realtime-event-type.enum';
import { RealtimeService } from '../../realtime/services/realtime.service';
import { SettingsService } from '../../settings/services/settings.service';
import { DEFAULT_BIBLE_VERSION_ID } from '../data/versions';
import {
  BIBLE_CONTENT_PROVIDER,
  type BibleContentProvider,
} from '../interfaces/bible-content-provider.interface';
import type {
  BibleVersion,
  BibleVersionCatalog,
  BibleVersionChange,
} from '../interfaces/bible-content.interface';
import { BibleContextService } from './bible-context.service';

/** Intervalo mínimo entre tentativas quando o Holyrics não responde. */
const RETRY_AFTER_MS = 60_000;

/** "pt_nvi" -> "NVI" */
const abbreviationOf = (versionId: string): string =>
  versionId.replace(/^[a-z]{2,3}_/i, '').toUpperCase();

/**
 * Versões disponíveis e versão atual da Bíblia. A escolha vale para todos os
 * dispositivos e para os comandos de voz, e sobrevive a reinícios.
 */
@Injectable()
export class BibleVersionService implements OnApplicationBootstrap {
  private installed: BibleVersion[] | null = null;
  private warning: string | null = null;
  private lastAttemptAt = 0;
  private loading: Promise<void> | null = null;

  constructor(
    @Inject(BIBLE_CONTENT_PROVIDER)
    private readonly contentProvider: BibleContentProvider,
    private readonly contextService: BibleContextService,
    private readonly settingsService: SettingsService,
    private readonly realtimeService: RealtimeService,
    private readonly projectionService: HolyricsBibleProjectionService,
  ) {
    const saved = this.settingsService.getBibleVersionId();

    if (saved) {
      this.contextService.setVersion(saved);
    }
  }

  onApplicationBootstrap(): void {
    void this.refresh();
  }

  /** Consulta o Holyrics novamente. */
  async getCatalog(): Promise<BibleVersionCatalog> {
    await this.refresh();
    return this.peekCatalog();
  }

  /** Última lista conhecida, sem esperar pela rede. */
  peekCatalog(): BibleVersionCatalog {
    if (!this.installed && Date.now() - this.lastAttemptAt > RETRY_AFTER_MS) {
      void this.refresh();
    }

    const available = this.installed ?? this.contentProvider.listVersions();

    return {
      source: this.installed ? 'holyrics' : 'local-fallback',
      items: this.selectVisible(available),
      available,
      warning: this.installed ? null : this.warning,
    };
  }

  /**
   * Define quais versões aparecem. O Holyrics não informa quais exigem
   * ativação, então a escolha é de quem opera o sistema.
   */
  async setVisible(versionIds: unknown): Promise<BibleVersionCatalog> {
    const catalog = await this.getCatalog();

    if (catalog.source !== 'holyrics') {
      throw new BadRequestException(
        'Conecte o Holyrics para escolher as versões.',
      );
    }

    const ids = Array.isArray(versionIds)
      ? catalog.available
          .map(({ id }) => id)
          .filter((id) => versionIds.includes(id))
      : [];

    if (!ids.length) {
      throw new BadRequestException('Marque ao menos uma versão.');
    }

    this.settingsService.saveBibleVisibleVersionIds(ids);
    this.realtimeService.emit(RealtimeEventType.BIBLE_VERSIONS_UPDATED, {
      versionIds: ids,
    });

    return this.peekCatalog();
  }

  current(): BibleVersion {
    const { versionId } = this.contextService.getContext();
    const { items } = this.peekCatalog();

    // Holyrics fora do ar: mantém a versão dele que já estava escolhida.
    if (!this.installed && versionId.includes('_')) {
      return {
        id: versionId,
        name: abbreviationOf(versionId),
        abbreviation: abbreviationOf(versionId),
        holyricsVersion: versionId,
        aliases: [],
        contentAvailable: false,
      };
    }

    return (
      this.find(versionId, items) ??
      this.find(DEFAULT_BIBLE_VERSION_ID, items) ??
      items[0]
    );
  }

  async require(versionId: unknown): Promise<BibleVersion> {
    if (typeof versionId !== 'string' || !versionId.trim()) {
      throw new BadRequestException('Informe a versão da Bíblia.');
    }

    const id = versionId.trim();
    let version = this.peekCatalog().items.find((item) => item.id === id);

    if (!version) {
      version = (await this.getCatalog()).items.find((item) => item.id === id);
    }

    if (!version) {
      throw new NotFoundException(`Versão bíblica não encontrada: ${id}.`);
    }

    return version;
  }

  /** Define a versão sem apresentar nada. */
  use(version: BibleVersion): void {
    this.contextService.setVersion(version.id);
    this.settingsService.saveBibleVersionId(version.id);
  }

  /**
   * Troca a versão. O versículo atual só é reapresentado se o Holyrics estiver
   * mostrando um versículo agora.
   */
  async change(
    versionId: unknown,
    source: 'voice' | 'manual',
  ): Promise<BibleVersionChange> {
    const version = await this.require(versionId);

    if (version.id === this.current().id) {
      return { version, delivery: 'unchanged' };
    }

    this.use(version);

    const { bookId, chapter, verse } = this.contextService.getContext();
    const book = bookId ? this.contentProvider.findBook(bookId) : undefined;
    let delivery: Exclude<BibleVersionChange['delivery'], 'unchanged'> =
      'next-passage';

    if (book && chapter && verse) {
      if (await this.projectionService.isShowingVerse()) {
        const projection = await this.projectionService.project({
          reference: `${book.name} ${chapter}:${verse}`,
          version: version.holyricsVersion,
        });
        delivery = projection.delivery;
      }
    }

    this.realtimeService.emit(RealtimeEventType.BIBLE_VERSION_CHANGED, {
      versionId: version.id,
      version: version.abbreviation,
      source,
      delivery,
    });

    return { version, delivery };
  }

  private find(
    versionId: string,
    items: BibleVersion[],
  ): BibleVersion | undefined {
    const abbreviation = abbreviationOf(versionId);

    return (
      items.find(({ id }) => id === versionId) ??
      items.find((item) => item.abbreviation === abbreviation)
    );
  }

  /** Sem escolha salva, mostra apenas o idioma configurado. */
  private selectVisible(available: BibleVersion[]): BibleVersion[] {
    const chosen = this.settingsService.getBibleVisibleVersionIds();
    let visible = available;

    if (chosen) {
      // A lista padrão usa outros identificadores: compara pela sigla.
      const abbreviations = new Set(chosen.map(abbreviationOf));
      visible = available.filter((version) =>
        this.installed
          ? chosen.includes(version.id)
          : abbreviations.has(version.abbreviation),
      );
    } else if (this.installed) {
      const language = this.settingsService.getSettings().language.slice(0, 2);
      visible = available.filter(({ id }) => id.startsWith(`${language}_`));
    }

    return visible.length ? visible : available;
  }

  private refresh(): Promise<void> {
    this.loading ??= this.load().finally(() => {
      this.loading = null;
    });

    return this.loading;
  }

  private async load(): Promise<void> {
    const result = await this.projectionService.listVersions();
    this.lastAttemptAt = Date.now();

    if (result.ok) {
      this.installed = this.toVersions(result.items);
      this.warning = null;
      return;
    }

    this.installed = null;
    this.warning = result.reason;
  }

  /** Agrupa atalhos na versão de origem e põe o idioma configurado primeiro. */
  private toVersions(items: HolyricsBibleVersionItem[]): BibleVersion[] {
    const preferred = this.settingsService.getSettings().language.slice(0, 2);
    const grouped = new Map<string, HolyricsBibleVersionItem[]>();

    for (const item of items) {
      grouped.set(item.version, [...(grouped.get(item.version) ?? []), item]);
    }

    const versions = [...grouped.entries()].map(([id, group]) => {
      const main = group.find(({ key }) => key === id) ?? group[0];

      return {
        id,
        main,
        language: main.language ?? id.split('_')[0],
        aliases: group
          .filter((item) => item !== main)
          .map(({ title }) => title),
      };
    });

    versions.sort(
      (left, right) =>
        Number(right.language === preferred) -
          Number(left.language === preferred) ||
        left.id.localeCompare(right.id),
    );

    const used = new Set<string>();

    return versions.map(({ id, main, language, aliases }) => {
      let abbreviation = abbreviationOf(id);

      if (used.has(abbreviation)) {
        abbreviation = `${abbreviation} (${language.toUpperCase()})`;
      }

      used.add(abbreviation);

      return {
        id,
        name: main.title,
        abbreviation,
        holyricsVersion: id,
        aliases,
        contentAvailable: false as const,
      };
    });
  }
}
