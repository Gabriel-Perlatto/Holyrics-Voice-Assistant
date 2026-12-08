import { Inject, Injectable } from '@nestjs/common';
import { join } from 'node:path';
import type { AudioCapture } from '../interfaces/audio-capture.interface';
import {
  SHERPA_RUNTIME_LOADER,
  type SherpaOfflineRecognizer,
  type SherpaRuntime,
  type SherpaRuntimeLoader,
  type SherpaVad,
} from '../interfaces/sherpa-runtime.interface';
import type { SpeechConfiguration } from '../interfaces/speech.interface';
import { AUDIO_CAPTURE } from '../interfaces/vosk-runtime.interface';
import { SherpaSpeechProvider } from './sherpa-speech.provider';

const SAMPLE_RATE = 16_000;
const VAD_WINDOW = 512;
/** Trechos aguardando transcrição antes de descartar o mais antigo. */
const MAX_QUEUED_SEGMENTS = 3;

/**
 * Whisper turbo: não é streaming. Um detector de voz separa os trechos de
 * fala e cada um é transcrito depois que termina.
 */
@Injectable()
export class WhisperSpeechProvider extends SherpaSpeechProvider {
  protected readonly engine = 'whisper';
  protected readonly requiredFiles = [
    'turbo-encoder.int8.onnx',
    'turbo-decoder.int8.onnx',
    'turbo-tokens.txt',
    'silero_vad.onnx',
  ];
  private recognizer: SherpaOfflineRecognizer | null = null;
  private vad: SherpaVad | null = null;
  private window: number[] = [];
  private queue: Float32Array[] = [];
  private worker: Promise<void> | null = null;

  constructor(
    @Inject(SHERPA_RUNTIME_LOADER) runtimeLoader: SherpaRuntimeLoader,
    @Inject(AUDIO_CAPTURE) audioCapture: AudioCapture,
  ) {
    super(runtimeLoader, audioCapture);
  }

  protected async createEngine(
    runtime: SherpaRuntime,
    modelPath: string,
    configuration: SpeechConfiguration,
  ): Promise<void> {
    this.vad = new runtime.Vad(
      {
        sileroVad: {
          model: join(modelPath, 'silero_vad.onnx'),
          threshold: 0.5,
          minSilenceDuration: 0.5,
          minSpeechDuration: 0.25,
          windowSize: VAD_WINDOW,
          maxSpeechDuration: 12,
        },
        sampleRate: SAMPLE_RATE,
        numThreads: 1,
      },
      60,
    );
    this.recognizer = await runtime.OfflineRecognizer.createAsync({
      featConfig: { sampleRate: SAMPLE_RATE, featureDim: 80 },
      modelConfig: {
        whisper: {
          encoder: join(modelPath, 'turbo-encoder.int8.onnx'),
          decoder: join(modelPath, 'turbo-decoder.int8.onnx'),
          language: configuration.language.split('-')[0],
          task: 'transcribe',
        },
        tokens: join(modelPath, 'turbo-tokens.txt'),
        numThreads: 4,
        provider: 'cpu',
      },
    });
  }

  protected processSamples(samples: Float32Array): void {
    if (!this.vad) {
      return;
    }

    for (const sample of samples) {
      this.window.push(sample);

      if (this.window.length === VAD_WINDOW) {
        this.vad.acceptWaveform(Float32Array.from(this.window));
        this.window = [];
      }
    }

    this.collectSegments();
  }

  protected async flush(): Promise<void> {
    if (!this.vad) {
      return;
    }

    this.window = [];
    this.vad.flush();
    this.collectSegments();
    await this.worker;
  }

  protected releaseEngine(): void {
    this.queue = [];
    this.window = [];
    this.vad = null;
    this.recognizer = null;
  }

  private collectSegments(): void {
    while (this.vad && !this.vad.isEmpty()) {
      this.queue.push(this.vad.front(false).samples);
      this.vad.pop();

      if (this.queue.length > MAX_QUEUED_SEGMENTS) {
        this.queue.shift();
        this.logger.warn(
          'O computador não está acompanhando a fala: um trecho antigo foi descartado.',
        );
      }
    }

    if (this.queue.length > 0 && !this.worker) {
      this.worker = this.transcribeQueue().finally(() => {
        this.worker = null;
      });
    }
  }

  private async transcribeQueue(): Promise<void> {
    try {
      let samples = this.queue.shift();

      while (samples && this.recognizer) {
        const stream = this.recognizer.createStream();
        stream.acceptWaveform({ samples, sampleRate: SAMPLE_RATE });
        const result = await this.recognizer.decodeAsync(stream);
        this.emitTranscription(result.text, true);
        samples = this.queue.shift();
      }
    } catch (error) {
      this.handleCaptureFailure(
        `Falha ao transcrever áudio: ${this.describe(error)}`,
      );
    }
  }
}
