import {
  Inject,
  Injectable,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { RealtimeEventType } from '../../realtime/enums/realtime-event-type.enum';
import { RealtimeService } from '../../realtime/services/realtime.service';
import { SettingsService } from '../../settings/services/settings.service';
import type {
  ScreenText,
  ScreenTextStatus,
} from '../interfaces/screen-text.interface';
import { HTTP_FETCH, type HttpFetch } from '../providers/http-client.provider';

const POLL_INTERVAL_MS = 1_000;
const REQUEST_TIMEOUT_MS = 2_000;
const DEFAULT_PLUGIN_PORT = 8080;

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

/**
 * Lê o texto do telão na tela de retorno do "Plugin Holyrics". O API Server
 * não entrega o texto de versículos.
 */
@Injectable()
export class HolyricsStageViewService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private status: ScreenTextStatus = { available: false, content: null };
  private timer: NodeJS.Timeout | null = null;
  private busy = false;

  constructor(
    private readonly settingsService: SettingsService,
    private readonly realtimeService: RealtimeService,
    @Inject(HTTP_FETCH)
    private readonly httpFetch: HttpFetch,
  ) {}

  onApplicationBootstrap(): void {
    this.timer = setInterval(() => void this.refresh(), POLL_INTERVAL_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
    }
  }

  getStatus(): ScreenTextStatus {
    return this.status;
  }

  async refresh(): Promise<void> {
    if (this.busy) {
      return;
    }

    this.busy = true;

    try {
      const next = await this.read();

      if (JSON.stringify(next) !== JSON.stringify(this.status)) {
        this.status = next;
        this.realtimeService.emit(RealtimeEventType.SCREEN_TEXT_CHANGED, next);
      }
    } finally {
      this.busy = false;
    }
  }

  private async read(): Promise<ScreenTextStatus> {
    const unavailable: ScreenTextStatus = { available: false, content: null };
    const { holyricsConnectionMode, holyricsHost } =
      this.settingsService.getSettings();

    if (holyricsConnectionMode === 'web' || !holyricsHost) {
      return unavailable;
    }

    const port = Number(process.env.HOLYRICS_PLUGIN_PORT) || DEFAULT_PLUGIN_PORT;

    try {
      const response = await this.httpFetch(
        `http://${holyricsHost}:${port}/stage-view/text.json?html_type=0`,
        { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) },
      );
      const body = (await response.json()) as {
        map?: Record<string, unknown>;
      };

      // `is_error`: o plugin está no ar, mas ainda não achou o Holyrics.
      if (!response.ok || !body.map || body.map.is_error === '_true') {
        return unavailable;
      }

      return { available: true, content: this.parse(body.map) };
    } catch {
      return unavailable;
    }
  }

  /** O plugin entrega HTML; o `/preacher` recebe somente texto puro. */
  private parse(map: Record<string, unknown>): ScreenText | null {
    let html = typeof map.text === 'string' ? map.text : '';
    let version: string | null = null;

    html = html
      .replace(/<span[^>]*visibility:\s*hidden[^>]*>.*?<\/span>/gis, '')
      .replace(
        /<span[^>]*font-size:\s*50%[^>]*>\s*\(([^<()]*)\)\s*<\/span>/gi,
        (_match, name: string) => {
          version = name.trim();
          return '';
        },
      );

    const text = this.toPlainText(html);

    if (!text) {
      return null;
    }

    return {
      reference:
        this.toPlainText(typeof map.header === 'string' ? map.header : '') ||
        null,
      text,
      version,
    };
  }

  private toPlainText(html: string): string {
    return html
      .replace(/<br\s*\/?>|\n/gi, '\n')
      .replace(/<[^>]*>/g, '')
      .replace(/&#(\d+);/g, (_match, code: string) =>
        String.fromCodePoint(Number(code)),
      )
      .replace(
        /&([a-z]+);/gi,
        (match, name: string) => ENTITIES[name.toLowerCase()] ?? match,
      )
      .replace(/[^\S\n]+/g, ' ')
      .replace(/ ?\n ?/g, '\n')
      .trim();
  }
}
