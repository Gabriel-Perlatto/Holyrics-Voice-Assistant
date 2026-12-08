import type { SpeechErrorCode } from '../enums/speech-error-code.enum';
import type { SpeechState } from '../enums/speech-state.enum';

export type SpeechEngine = 'vosk' | 'nemotron' | 'whisper';

export interface SpeechConfiguration {
  engine: SpeechEngine;
  modelPath: string;
  microphone: string;
  language: string;
  sampleRate: number;
}

export interface SpeechTranscription {
  text: string;
  final: boolean;
  provider: SpeechEngine;
  receivedAt: string;
}

export interface SpeechMicrophone {
  id: string;
  name: string;
  isDefault: boolean;
}

export interface SpeechProviderStatus {
  provider: SpeechEngine;
  state: SpeechState;
  initialized: boolean;
  capturing: boolean;
  modelLoaded: boolean;
  modelPath: string | null;
  modelName: string | null;
  microphone: string | null;
  errorCode: SpeechErrorCode | null;
  message: string;
}

export interface SpeechStatus extends SpeechProviderStatus {
  autoStart: boolean;
  lastTranscription: SpeechTranscription | null;
}

export interface SpeechProviderHandlers {
  onTranscription(transcription: SpeechTranscription): void;
  onError(error: SpeechProviderError): void;
}

export class SpeechProviderError extends Error {
  constructor(
    readonly code: SpeechErrorCode,
    message: string,
  ) {
    super(message);
    this.name = SpeechProviderError.name;
  }
}
