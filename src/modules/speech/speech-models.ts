import type { SpeechEngine } from './interfaces/speech.interface';

/**
 * Pastas dos modelos que não precisam de caminho configurado. O Vosk segue
 * usando o caminho informado nas configurações.
 */
export const SHERPA_MODEL_PATHS: Record<
  Exclude<SpeechEngine, 'vosk'>,
  string
> = {
  nemotron:
    'models/pt-BR/sherpa-onnx-nemotron-3.5-asr-streaming-0.6b-560ms-int8-2026-06-11',
  whisper: 'models/pt-BR/sherpa-onnx-whisper-turbo',
};
