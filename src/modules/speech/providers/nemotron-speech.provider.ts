import { Inject, Injectable } from '@nestjs/common';
import { join } from 'node:path';
import type { AudioCapture } from '../interfaces/audio-capture.interface';
import {
  SHERPA_RUNTIME_LOADER,
  type SherpaOnlineRecognizer,
  type SherpaOnlineStream,
  type SherpaRuntime,
  type SherpaRuntimeLoader,
} from '../interfaces/sherpa-runtime.interface';
import type { SpeechConfiguration } from '../interfaces/speech.interface';
import { AUDIO_CAPTURE } from '../interfaces/vosk-runtime.interface';
import { SherpaSpeechProvider } from './sherpa-speech.provider';

const SAMPLE_RATE = 16_000;

/** Nemotron 3.5: transcreve enquanto a pessoa fala, como o Vosk. */
@Injectable()
export class NemotronSpeechProvider extends SherpaSpeechProvider {
  protected readonly engine = 'nemotron';
  protected readonly requiredFiles = [
    'encoder.int8.onnx',
    'decoder.int8.onnx',
    'joiner.int8.onnx',
    'tokens.txt',
  ];
  private recognizer: SherpaOnlineRecognizer | null = null;
  private stream: SherpaOnlineStream | null = null;
  private language = 'pt';
  private lastPartial = '';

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
    this.recognizer = new runtime.OnlineRecognizer({
      featConfig: { sampleRate: SAMPLE_RATE, featureDim: 80 },
      modelConfig: {
        transducer: {
          encoder: join(modelPath, 'encoder.int8.onnx'),
          decoder: join(modelPath, 'decoder.int8.onnx'),
          joiner: join(modelPath, 'joiner.int8.onnx'),
        },
        tokens: join(modelPath, 'tokens.txt'),
        numThreads: 4,
        provider: 'cpu',
      },
      // Fecha a frase após 1s de silêncio ou, sem pausa, após 12s.
      enableEndpoint: true,
      rule1MinTrailingSilence: 2.4,
      rule2MinTrailingSilence: 1.0,
      rule3MinUtteranceLength: 12,
    });
    this.language = configuration.language.split('-')[0];
    this.stream = this.recognizer.createStream();
    this.stream.setOption('language', this.language);
  }

  protected processSamples(samples: Float32Array): void {
    if (!this.recognizer || !this.stream) {
      return;
    }

    this.decode(samples);
    const text = this.recognizer.getResult(this.stream).text.trim();

    if (this.recognizer.isEndpoint(this.stream)) {
      this.finishSegment(text);
      return;
    }

    if (text && text !== this.lastPartial) {
      this.lastPartial = text;
      this.emitTranscription(text, false);
    }
  }

  protected async flush(): Promise<void> {
    if (!this.recognizer || !this.stream) {
      return;
    }

    // Silêncio no fim para o modelo liberar as últimas palavras.
    this.decode(new Float32Array(SAMPLE_RATE));
    this.finishSegment(this.recognizer.getResult(this.stream).text);
  }

  protected releaseEngine(): void {
    this.stream = null;
    this.recognizer = null;
    this.lastPartial = '';
  }

  private decode(samples: Float32Array): void {
    if (!this.recognizer || !this.stream) {
      return;
    }

    this.stream.acceptWaveform({ samples, sampleRate: SAMPLE_RATE });

    while (this.recognizer.isReady(this.stream)) {
      this.recognizer.decode(this.stream);
    }
  }

  private finishSegment(text: string): void {
    this.emitTranscription(text, true);
    this.lastPartial = '';

    if (this.recognizer && this.stream) {
      this.recognizer.reset(this.stream);
      this.stream.setOption('language', this.language);
    }
  }
}
