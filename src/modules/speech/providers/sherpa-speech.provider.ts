import { Logger } from '@nestjs/common';
import { existsSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { SpeechErrorCode } from '../enums/speech-error-code.enum';
import { SpeechState } from '../enums/speech-state.enum';
import type { AudioCapture } from '../interfaces/audio-capture.interface';
import type {
  SherpaRuntime,
  SherpaRuntimeLoader,
} from '../interfaces/sherpa-runtime.interface';
import type { SpeechProvider } from '../interfaces/speech-provider.interface';
import {
  SpeechProviderError,
  type SpeechConfiguration,
  type SpeechEngine,
  type SpeechMicrophone,
  type SpeechProviderHandlers,
  type SpeechProviderStatus,
} from '../interfaces/speech.interface';

/** Ciclo de vida comum aos motores que rodam sobre o sherpa-onnx. */
export abstract class SherpaSpeechProvider implements SpeechProvider {
  protected abstract readonly engine: SpeechEngine;
  protected abstract readonly requiredFiles: readonly string[];
  protected readonly logger = new Logger(this.constructor.name);
  private handlers: SpeechProviderHandlers | null = null;
  private configuration: SpeechConfiguration | null = null;
  private pendingByte: Buffer = Buffer.alloc(0);
  private current: Omit<SpeechProviderStatus, 'provider'> = this.idleStatus(
    'Provider aguardando configuração.',
  );

  constructor(
    private readonly runtimeLoader: SherpaRuntimeLoader,
    private readonly audioCapture: AudioCapture,
  ) {}

  protected abstract createEngine(
    runtime: SherpaRuntime,
    modelPath: string,
    configuration: SpeechConfiguration,
  ): Promise<void>;

  protected abstract processSamples(samples: Float32Array): void;

  /** Transcreve o que ainda estiver pendente quando a captura para. */
  protected abstract flush(): Promise<void>;

  protected abstract releaseEngine(): void;

  async initialize(
    configuration: SpeechConfiguration,
    handlers: SpeechProviderHandlers,
  ): Promise<SpeechProviderStatus> {
    await this.audioCapture.stop();
    this.releaseEngine();
    this.handlers = handlers;
    const modelPath = resolve(process.cwd(), configuration.modelPath);
    this.configuration = { ...configuration, modelPath };
    this.setStatus({
      ...this.idleStatus('Carregando o modelo de voz.'),
      state: SpeechState.INITIALIZING,
      modelPath,
      modelName: basename(modelPath),
      microphone: configuration.microphone,
    });

    try {
      this.validateModel(modelPath);
      await this.validateMicrophone(configuration.microphone);
      await this.createEngine(
        this.loadRuntime(),
        modelPath,
        this.configuration,
      );
      this.setStatus({
        state: SpeechState.READY,
        initialized: true,
        modelLoaded: true,
        message: 'Modelo carregado. Captura pronta para iniciar.',
      });
      this.logger.log(`Modelo carregado: ${basename(modelPath)}`);

      return this.getStatus();
    } catch (error) {
      this.releaseEngine();
      const providerError =
        error instanceof SpeechProviderError
          ? error
          : new SpeechProviderError(
              SpeechErrorCode.ENGINE_INITIALIZATION_FAILED,
              `Falha ao carregar o modelo de voz: ${this.describe(error)}`,
            );
      this.setError(providerError);
      throw providerError;
    }
  }

  async start(): Promise<SpeechProviderStatus> {
    if (!this.configuration || !this.current.initialized) {
      throw this.fail(
        SpeechErrorCode.ENGINE_INITIALIZATION_FAILED,
        'Inicialize o provider antes de iniciar a captura.',
      );
    }

    if (this.current.capturing) {
      return this.getStatus();
    }

    this.pendingByte = Buffer.alloc(0);
    this.setStatus({
      state: SpeechState.STARTING,
      errorCode: null,
      message: 'Iniciando captura de áudio.',
    });

    try {
      await this.audioCapture.start(
        this.configuration.microphone,
        this.configuration.sampleRate,
        {
          onAudio: (chunk) => this.handleAudio(chunk),
          onFailure: (message) => this.handleCaptureFailure(message),
        },
      );
    } catch (error) {
      throw this.fail(
        SpeechErrorCode.CAPTURE_FAILED,
        `Não foi possível iniciar a captura: ${this.describe(error)}`,
      );
    }

    this.setStatus({
      state: SpeechState.LISTENING,
      capturing: true,
      message: 'Captura e transcrição em andamento.',
    });

    return this.getStatus();
  }

  async stop(): Promise<SpeechProviderStatus> {
    await this.audioCapture.stop();
    await this.flushSafely();
    this.setStatus({
      state: SpeechState.STOPPED,
      capturing: false,
      errorCode: null,
      message: this.current.initialized
        ? 'Captura parada. O modelo permanece carregado.'
        : 'Captura parada.',
    });

    return this.getStatus();
  }

  getStatus(): SpeechProviderStatus {
    return { provider: this.engine, ...this.current };
  }

  listMicrophones(): Promise<SpeechMicrophone[]> {
    return this.audioCapture.listMicrophones();
  }

  async dispose(): Promise<void> {
    await this.audioCapture.stop();
    await this.flushSafely();
    this.releaseEngine();
    this.configuration = null;
    this.handlers = null;
    this.current = this.idleStatus('Provider encerrado.');
  }

  protected emitTranscription(text: string, final: boolean): void {
    const trimmed = text.trim();

    if (trimmed) {
      this.handlers?.onTranscription({
        text: trimmed,
        final,
        provider: this.engine,
        receivedAt: new Date().toISOString(),
      });
    }
  }

  protected handleCaptureFailure(message: string): void {
    const error = this.fail(SpeechErrorCode.CAPTURE_FAILED, message);
    this.handlers?.onError(error);
  }

  protected describe(error: unknown): string {
    return error instanceof Error ? error.message : 'erro desconhecido';
  }

  /** Converte PCM s16le em amostras entre -1 e 1. */
  private handleAudio(chunk: Buffer): void {
    // O pipe do ffmpeg pode cortar uma amostra de 2 bytes entre dois blocos.
    const data = this.pendingByte.length
      ? Buffer.concat([this.pendingByte, chunk])
      : chunk;
    const usableLength = data.length - (data.length % 2);
    this.pendingByte = Buffer.from(data.subarray(usableLength));
    const samples = new Float32Array(usableLength / 2);

    for (let index = 0; index < samples.length; index += 1) {
      samples[index] = data.readInt16LE(index * 2) / 32_768;
    }

    try {
      this.processSamples(samples);
    } catch (error) {
      this.handleCaptureFailure(
        `Falha ao processar áudio: ${this.describe(error)}`,
      );
    }
  }

  private async flushSafely(): Promise<void> {
    try {
      await this.flush();
    } catch (error) {
      this.logger.warn(
        `Não foi possível transcrever o fim da captura: ${this.describe(error)}`,
      );
    }
  }

  private loadRuntime(): SherpaRuntime {
    try {
      return this.runtimeLoader.load();
    } catch (error) {
      throw new SpeechProviderError(
        SpeechErrorCode.ENGINE_UNAVAILABLE,
        this.describe(error),
      );
    }
  }

  private validateModel(modelPath: string): void {
    if (!existsSync(modelPath)) {
      throw new SpeechProviderError(
        SpeechErrorCode.MODEL_NOT_FOUND,
        `Modelo não encontrado. Instale-o na pasta ${modelPath}.`,
      );
    }

    const missing = this.requiredFiles.filter(
      (file) => !existsSync(join(modelPath, file)),
    );

    if (missing.length > 0) {
      throw new SpeechProviderError(
        SpeechErrorCode.MODEL_INVALID,
        `Faltam arquivos no modelo: ${missing.join(', ')}.`,
      );
    }
  }

  private async validateMicrophone(microphone: string): Promise<void> {
    const microphones = await this.audioCapture.listMicrophones();

    if (!microphones.some(({ id }) => id === microphone)) {
      throw new SpeechProviderError(
        SpeechErrorCode.MICROPHONE_NOT_FOUND,
        'O microfone configurado não está disponível.',
      );
    }
  }

  private fail(code: SpeechErrorCode, message: string): SpeechProviderError {
    const error = new SpeechProviderError(code, message);
    this.setError(error);
    return error;
  }

  private setError(error: SpeechProviderError): void {
    this.setStatus({
      state: SpeechState.ERROR,
      capturing: false,
      errorCode: error.code,
      message: error.message,
    });
    this.logger.error(`${error.code}: ${error.message}`);
  }

  private setStatus(status: Partial<SpeechProviderStatus>): void {
    this.current = { ...this.current, ...status };
  }

  private idleStatus(
    message: string,
  ): Omit<SpeechProviderStatus, 'provider'> {
    return {
      state: SpeechState.IDLE,
      initialized: false,
      capturing: false,
      modelLoaded: false,
      modelPath: null,
      modelName: null,
      microphone: null,
      errorCode: null,
      message,
    };
  }
}
