/** Parte da API de `sherpa-onnx-node` usada pelos providers. */
export interface SherpaWaveform {
  samples: Float32Array;
  sampleRate: number;
}

export interface SherpaResult {
  text: string;
}

export interface SherpaOnlineStream {
  acceptWaveform(waveform: SherpaWaveform): void;
  setOption(key: string, value: string): void;
}

export interface SherpaOnlineRecognizer {
  createStream(): SherpaOnlineStream;
  isReady(stream: SherpaOnlineStream): boolean;
  decode(stream: SherpaOnlineStream): void;
  isEndpoint(stream: SherpaOnlineStream): boolean;
  reset(stream: SherpaOnlineStream): void;
  getResult(stream: SherpaOnlineStream): SherpaResult;
}

export interface SherpaOfflineStream {
  acceptWaveform(waveform: SherpaWaveform): void;
}

export interface SherpaOfflineRecognizer {
  createStream(): SherpaOfflineStream;
  decodeAsync(stream: SherpaOfflineStream): Promise<SherpaResult>;
}

export interface SherpaVad {
  acceptWaveform(samples: Float32Array): void;
  isEmpty(): boolean;
  front(enableExternalBuffer: boolean): { samples: Float32Array };
  pop(): void;
  flush(): void;
}

export interface SherpaRuntime {
  OnlineRecognizer: new (config: object) => SherpaOnlineRecognizer;
  OfflineRecognizer: {
    createAsync(config: object): Promise<SherpaOfflineRecognizer>;
  };
  Vad: new (config: object, bufferSizeInSeconds: number) => SherpaVad;
}

export interface SherpaRuntimeLoader {
  load(): SherpaRuntime;
}

export const SHERPA_RUNTIME_LOADER = Symbol('SHERPA_RUNTIME_LOADER');
