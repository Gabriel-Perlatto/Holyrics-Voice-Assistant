import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { HolyricsBibleProjectionService } from '../../holyrics/services/holyrics-bible-projection.service';
import { RealtimeEventType } from '../../realtime/enums/realtime-event-type.enum';
import { RealtimeService } from '../../realtime/services/realtime.service';
import {
  BIBLE_CONTENT_PROVIDER,
  type BibleContentProvider,
} from '../interfaces/bible-content-provider.interface';
import { BibleContextService } from './bible-context.service';
import { BibleVersionService } from './bible-version.service';

const POLL_INTERVAL_MS = 1_500;

/**
 * Acompanha o versículo que está no telão, inclusive quando escolhido no
 * próprio Holyrics, para o `/preacher` e o "próximo versículo" partirem dele.
 */
@Injectable()
export class BibleScreenSyncService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(BibleScreenSyncService.name);
  private timer: NodeJS.Timeout | null = null;
  private lastSeenId: string | null = null;
  private busy = false;

  constructor(
    @Inject(BIBLE_CONTENT_PROVIDER)
    private readonly contentProvider: BibleContentProvider,
    private readonly contextService: BibleContextService,
    private readonly versionService: BibleVersionService,
    private readonly realtimeService: RealtimeService,
    private readonly projectionService: HolyricsBibleProjectionService,
  ) {}

  onApplicationBootstrap(): void {
    this.timer = setInterval(() => void this.sync(), POLL_INTERVAL_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
    }
  }

  async sync(): Promise<void> {
    if (this.busy || this.isProjecting()) {
      return;
    }

    this.busy = true;

    try {
      const verseId = await this.projectionService.getPresentedVerseId();

      // `undefined`: não deu para consultar. Uma projeção nossa pode ter
      // começado durante a consulta, e a resposta já estaria velha.
      if (verseId === undefined || this.isProjecting()) {
        return;
      }

      // Só reage a mudanças no telão, não a diferenças com o contexto.
      if (verseId === this.lastSeenId) {
        return;
      }

      this.lastSeenId = verseId;

      if (verseId) {
        this.follow(verseId);
      }
    } catch (error) {
      this.logger.warn(
        `Falha ao acompanhar o telão: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    } finally {
      this.busy = false;
    }
  }

  private isProjecting(): boolean {
    const attemptedAt = this.projectionService.getStatus()?.attemptedAt;

    return Boolean(
      attemptedAt &&
        Date.now() - Date.parse(attemptedAt) < POLL_INTERVAL_MS,
    );
  }

  /** O identificador do Holyrics tem o formato LLCCCVVV. */
  private follow(verseId: string): void {
    const match = /^(\d{2})(\d{3})(\d{3})$/.exec(verseId);

    if (!match) {
      return;
    }

    const [bookNumber, chapter, verse] = match.slice(1).map(Number);
    const book = this.contentProvider.listBooks()[bookNumber - 1];

    if (
      !book ||
      !this.contentProvider
        .listVerses(book.id, chapter)
        .some(({ number }) => number === verse)
    ) {
      return;
    }

    const context = this.contextService.getContext();

    if (
      context.bookId === book.id &&
      context.chapter === chapter &&
      context.verse === verse
    ) {
      return;
    }

    const version = this.versionService.current();

    this.contextService.selectPassage({
      versionId: version.id,
      bookId: book.id,
      chapter,
      verse,
    });
    this.realtimeService.emit(RealtimeEventType.BIBLE_CHANGED, {
      book: book.id,
      chapter,
      verse,
      version: version.abbreviation,
      versionId: version.id,
      source: 'holyrics',
      delivery: 'holyrics',
      deliveredToHolyrics: true,
    });
  }
}
