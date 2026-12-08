import { Injectable } from '@nestjs/common';
import type { SpeechProvider } from '../interfaces/speech-provider.interface';
import type {
  SpeechConfiguration,
  SpeechEngine,
  SpeechMicrophone,
  SpeechProviderHandlers,
  SpeechProviderStatus,
} from '../interfaces/speech.interface';
import { NemotronSpeechProvider } from './nemotron-speech.provider';
import { VoskSpeechProvider } from './vosk-speech.provider';
import { WhisperSpeechProvider } from './whisper-speech.provider';

/**
 * Repassa as chamadas ao motor escolhido nas configurações. Só um motor fica
 * carregado por vez, porque cada modelo ocupa muita memória.
 */
@Injectable()
export class SelectableSpeechProvider implements SpeechProvider {
  private readonly engines: Record<SpeechEngine, SpeechProvider>;
  private active: SpeechProvider;

  constructor(
    vosk: VoskSpeechProvider,
    nemotron: NemotronSpeechProvider,
    whisper: WhisperSpeechProvider,
  ) {
    this.engines = { vosk, nemotron, whisper };
    this.active = vosk;
  }

  async initialize(
    configuration: SpeechConfiguration,
    handlers: SpeechProviderHandlers,
  ): Promise<SpeechProviderStatus> {
    const next = this.engines[configuration.engine];

    if (next !== this.active) {
      await this.active.dispose();
      this.active = next;
    }

    return next.initialize(configuration, handlers);
  }

  start(): Promise<SpeechProviderStatus> {
    return this.active.start();
  }

  stop(): Promise<SpeechProviderStatus> {
    return this.active.stop();
  }

  getStatus(): SpeechProviderStatus {
    return this.active.getStatus();
  }

  listMicrophones(): Promise<SpeechMicrophone[]> {
    return this.active.listMicrophones();
  }

  dispose(): Promise<void> {
    return this.active.dispose();
  }
}
