import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { RealtimeEventType } from '../../realtime/enums/realtime-event-type.enum';
import { RealtimeService } from '../../realtime/services/realtime.service';
import type { UpdateSettingsDto } from '../dto/update-settings.dto';
import type {
  PublicSettings,
  Settings,
} from '../interfaces/settings.interface';
import { SettingsRepository } from '../repositories/settings.repository';
import { ModelPathService } from './model-path.service';

const HOST_PATTERN = /^[a-zA-Z0-9.-]+$/;
const LANGUAGE_PATTERN = /^[a-z]{2}(?:-[A-Z]{2})?$/;

@Injectable()
export class SettingsService {
  private readonly logger = new Logger(SettingsService.name);

  constructor(
    private readonly settingsRepository: SettingsRepository,
    private readonly realtimeService: RealtimeService,
    private readonly modelPathService: ModelPathService,
  ) {}

  getSettings(): Settings {
    return this.settingsRepository.find();
  }

  getBibleVersionId(): string | null {
    return this.settingsRepository.findBibleVersionId();
  }

  saveBibleVersionId(versionId: string): void {
    this.settingsRepository.saveBibleVersionId(versionId);
  }

  getBibleVisibleVersionIds(): string[] | null {
    return this.settingsRepository.findBibleVisibleVersionIds();
  }

  saveBibleVisibleVersionIds(versionIds: string[]): void {
    this.settingsRepository.saveBibleVisibleVersionIds(versionIds);
  }

  getPublicSettings(): PublicSettings {
    return this.toPublicSettings(this.getSettings());
  }

  updateSettings(input: UpdateSettingsDto): PublicSettings {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      throw new BadRequestException('Configurações inválidas.');
    }

    const currentSettings = this.settingsRepository.find();
    const holyricsConnectionMode = this.validateHolyricsConnectionMode(
      input.holyricsConnectionMode,
      currentSettings.holyricsConnectionMode ?? 'local',
    );
    const holyricsHost = this.validateHost(input.holyricsHost);
    const holyricsPort = this.validatePort(input.holyricsPort);
    const holyricsApiKey = this.validateSecret(
      input.holyricsApiKey,
      currentSettings.holyricsApiKey,
      'A API key do Holyrics',
    );
    const holyricsApiToken = this.validateApiToken(
      input.holyricsApiToken,
      currentSettings.holyricsApiToken,
    );
    const language = this.validateLanguage(input.language);
    const microphone = this.validateOptionalText(
      input.microphone,
      'Microfone',
      255,
    );
    const speechEngine = this.validateSpeechEngine(
      input.speechEngine,
      currentSettings.speechEngine ?? 'vosk',
    );
    const voskModelPath = this.modelPathService.normalize(
      input.voskModelPath,
    );
    const speechAutoStart = this.validateBoolean(
      input.speechAutoStart,
      currentSettings.speechAutoStart,
      'Inicialização automática da captura',
    );
    const voiceActivationWord = this.validateVoiceActivationWord(
      input.voiceActivationWord,
      currentSettings.voiceActivationWord,
    );

    const settings = this.settingsRepository.save({
      holyricsConnectionMode,
      holyricsHost,
      holyricsPort,
      holyricsApiKey,
      holyricsApiToken,
      language,
      microphone,
      speechEngine,
      voskModelPath,
      speechAutoStart,
      voiceActivationWord,
    });

    const publicSettings = this.toPublicSettings(settings);

    this.realtimeService.emit(
      RealtimeEventType.SETTINGS_UPDATED,
      {
        holyricsConfigured: Boolean(
          publicSettings.holyricsConnectionMode === 'web'
            ? publicSettings.holyricsApiKeyConfigured &&
                publicSettings.holyricsApiTokenConfigured
            : publicSettings.holyricsHost &&
                publicSettings.holyricsPort &&
                publicSettings.holyricsApiTokenConfigured,
        ),
        holyricsConnectionMode:
          publicSettings.holyricsConnectionMode,
        holyricsApiKeyConfigured:
          publicSettings.holyricsApiKeyConfigured,
        holyricsApiTokenConfigured:
          publicSettings.holyricsApiTokenConfigured,
        language: publicSettings.language,
        microphoneConfigured: Boolean(publicSettings.microphone),
        voskModelConfigured: Boolean(publicSettings.voskModelPath),
        speechEngine: publicSettings.speechEngine,
        speechAutoStart: publicSettings.speechAutoStart,
        voiceActivationWord: publicSettings.voiceActivationWord,
        updatedAt: publicSettings.updatedAt,
      },
    );

    this.logger.log('Configurações atualizadas.');

    return publicSettings;
  }

  private validateHolyricsConnectionMode(
    value: unknown,
    currentValue: Settings['holyricsConnectionMode'],
  ): Settings['holyricsConnectionMode'] {
    if (value === undefined) {
      return currentValue;
    }

    if (value !== 'local' && value !== 'web') {
      throw new BadRequestException(
        'O modo de conexão do Holyrics deve ser local ou web.',
      );
    }

    return value;
  }

  private validateSpeechEngine(
    value: unknown,
    currentValue: Settings['speechEngine'],
  ): Settings['speechEngine'] {
    if (value === undefined) {
      return currentValue;
    }

    if (value !== 'vosk' && value !== 'nemotron' && value !== 'whisper') {
      throw new BadRequestException(
        'O motor de voz deve ser vosk, nemotron ou whisper.',
      );
    }

    return value;
  }

  private validateHost(value: unknown): string {
    if (typeof value !== 'string') {
      throw new BadRequestException(
        'O host do Holyrics deve ser um texto.',
      );
    }

    const host = value.trim();

    if (host.length > 255) {
      throw new BadRequestException(
        'O host do Holyrics deve ter no máximo 255 caracteres.',
      );
    }

    if (host && !HOST_PATTERN.test(host)) {
      throw new BadRequestException(
        'Informe apenas o IP ou nome da máquina do Holyrics, sem protocolo ou caminho.',
      );
    }

    return host;
  }

  private validatePort(value: unknown): number | null {
    if (value === null || value === undefined || value === '') {
      return null;
    }

    if (
      typeof value !== 'number' ||
      !Number.isInteger(value) ||
      value < 1 ||
      value > 65_535
    ) {
      throw new BadRequestException(
        'A porta do Holyrics deve ser um número inteiro entre 1 e 65535.',
      );
    }

    return value;
  }

  private validateApiToken(
    value: unknown,
    currentToken: string | null,
  ): string | null {
    return this.validateSecret(
      value,
      currentToken,
      'O token da API Holyrics',
    );
  }

  private validateSecret(
    value: unknown,
    currentValue: string | null,
    fieldName: string,
  ): string | null {
    if (value === undefined) {
      return currentValue;
    }

    if (value === null) {
      return null;
    }

    if (typeof value !== 'string') {
      throw new BadRequestException(
        `${fieldName} deve ser um texto.`,
      );
    }

    const secret = value.trim();

    if (!secret) {
      throw new BadRequestException(
        `Informe um valor válido para ${fieldName.toLowerCase()} ou use a opção para remover o valor salvo.`,
      );
    }

    if (secret.length > 1_024) {
      throw new BadRequestException(
        `${fieldName} deve ter no máximo 1024 caracteres.`,
      );
    }

    return secret;
  }

  private validateLanguage(value: unknown): string {
    if (typeof value !== 'string') {
      throw new BadRequestException('O idioma deve ser um texto.');
    }

    const language = value.trim();

    if (!LANGUAGE_PATTERN.test(language)) {
      throw new BadRequestException(
        'O idioma deve usar um código como pt-BR.',
      );
    }

    return language;
  }

  private validateOptionalText(
    value: unknown,
    fieldName: string,
    maximumLength: number,
  ): string | null {
    if (value === null || value === undefined || value === '') {
      return null;
    }

    if (typeof value !== 'string') {
      throw new BadRequestException(`${fieldName} deve ser um texto.`);
    }

    const text = value.trim();

    if (!text) {
      return null;
    }

    if (text.length > maximumLength) {
      throw new BadRequestException(
        `${fieldName} deve ter no máximo ${maximumLength} caracteres.`,
      );
    }

    return text;
  }

  private validateBoolean(
    value: unknown,
    currentValue: boolean,
    fieldName: string,
  ): boolean {
    if (value === undefined) {
      return currentValue;
    }

    if (typeof value !== 'boolean') {
      throw new BadRequestException(`${fieldName} deve ser verdadeiro ou falso.`);
    }

    return value;
  }

  private validateVoiceActivationWord(
    value: unknown,
    currentValue: string | null,
  ): string | null {
    if (value === undefined) {
      return currentValue;
    }

    return this.validateOptionalText(value, 'Palavra de ativação', 50);
  }

  private toPublicSettings(settings: Settings): PublicSettings {
    const {
      holyricsApiKey,
      holyricsApiToken,
      ...publicSettings
    } = settings;

    return {
      ...publicSettings,
      holyricsApiKeyConfigured: Boolean(holyricsApiKey),
      holyricsApiTokenConfigured: Boolean(holyricsApiToken),
      voskModelPathStatus: this.modelPathService.inspect(
        settings.voskModelPath,
      ),
    };
  }
}
