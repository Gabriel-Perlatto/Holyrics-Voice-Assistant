import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SpeechErrorCode } from '../enums/speech-error-code.enum';
import { SpeechState } from '../enums/speech-state.enum';
import type {
  AudioCapture,
  AudioCaptureHandlers,
} from '../interfaces/audio-capture.interface';
import type { SherpaRuntimeLoader } from '../interfaces/sherpa-runtime.interface';
import type {
  SpeechConfiguration,
  SpeechTranscription,
} from '../interfaces/speech.interface';
import { NemotronSpeechProvider } from './nemotron-speech.provider';
import { SelectableSpeechProvider } from './selectable-speech.provider';
import { VoskSpeechProvider } from './vosk-speech.provider';
import { WhisperSpeechProvider } from './whisper-speech.provider';

const FILES = [
  'encoder.int8.onnx',
  'decoder.int8.onnx',
  'joiner.int8.onnx',
  'tokens.txt',
  'turbo-encoder.int8.onnx',
  'turbo-decoder.int8.onnx',
  'turbo-tokens.txt',
  'silero_vad.onnx',
];

describe('providers sherpa-onnx', () => {
  let modelPath: string;
  let audio: AudioCaptureHandlers;
  let received: SpeechTranscription[];
  const capture: jest.Mocked<AudioCapture> = {
    listMicrophones: jest
      .fn()
      .mockResolvedValue([{ id: 'default', name: 'x', isDefault: true }]),
    start: jest.fn(async (_microphone, _rate, handlers) => {
      audio = handlers;
    }),
    stop: jest.fn().mockResolvedValue(undefined),
  };
  const handlers = {
    onTranscription: (item: SpeechTranscription) => received.push(item),
    onError: jest.fn(),
  };
  const configuration = (
    engine: SpeechConfiguration['engine'],
    path = modelPath,
  ): SpeechConfiguration => ({
    engine,
    modelPath: path,
    microphone: 'default',
    language: 'pt-BR',
    sampleRate: 16_000,
  });

  beforeAll(() => {
    modelPath = mkdtempSync(join(tmpdir(), 'hva-sherpa-'));
    FILES.forEach((file) => writeFileSync(join(modelPath, file), ''));
  });
  afterAll(() => rmSync(modelPath, { recursive: true, force: true }));
  beforeEach(() => {
    received = [];
    jest.clearAllMocks();
  });

  function nemotron() {
    const stream = { acceptWaveform: jest.fn(), setOption: jest.fn() };
    const state = { text: '', endpoint: false };
    const recognizer = {
      createStream: () => stream,
      isReady: () => false,
      decode: jest.fn(),
      isEndpoint: () => state.endpoint,
      reset: jest.fn(),
      getResult: () => ({ text: state.text }),
    };
    const loader = {
      load: () => ({
        OnlineRecognizer: jest.fn(() => recognizer),
      }),
    } as unknown as SherpaRuntimeLoader;

    return {
      provider: new NemotronSpeechProvider(loader, capture),
      stream,
      state,
      recognizer,
    };
  }

  function whisper(decode: () => Promise<{ text: string }>) {
    const segments: Float32Array[] = [];
    const vad = {
      acceptWaveform: jest.fn(() => segments.push(new Float32Array(512))),
      isEmpty: () => segments.length === 0,
      front: () => ({ samples: segments[0] }),
      pop: () => segments.shift(),
      flush: jest.fn(),
    };
    const recognizer = {
      createStream: () => ({ acceptWaveform: jest.fn() }),
      decodeAsync: jest.fn(decode),
    };
    const loader = {
      load: () => ({
        Vad: jest.fn(() => vad),
        OfflineRecognizer: { createAsync: async () => recognizer },
      }),
    } as unknown as SherpaRuntimeLoader;

    return { provider: new WhisperSpeechProvider(loader, capture), recognizer };
  }

  it('Nemotron emite parcial e depois final, em português', async () => {
    const { provider, state, stream, recognizer } = nemotron();
    await provider.initialize(configuration('nemotron'), handlers);
    await provider.start();

    state.text = 'João três';
    audio.onAudio(Buffer.alloc(3200));
    state.endpoint = true;
    audio.onAudio(Buffer.alloc(3200));

    expect(stream.setOption).toHaveBeenCalledWith('language', 'pt');
    expect(received.map(({ final }) => final)).toEqual([false, true]);
    expect(received[1]).toMatchObject({
      text: 'João três',
      provider: 'nemotron',
    });
    expect(recognizer.reset).toHaveBeenCalled();
  });

  it('não perde o alinhamento quando um bloco corta uma amostra', async () => {
    const { provider, stream } = nemotron();
    await provider.initialize(configuration('nemotron'), handlers);
    await provider.start();
    const pcm = Buffer.alloc(4);
    pcm.writeInt16LE(16_384, 0);
    pcm.writeInt16LE(-16_384, 2);

    audio.onAudio(pcm.subarray(0, 3));
    audio.onAudio(pcm.subarray(3));

    const samples = stream.acceptWaveform.mock.calls.flatMap(([wave]) => [
      ...wave.samples,
    ]);
    expect(samples).toEqual([0.5, -0.5]);
  });

  it('Whisper transcreve o trecho detectado e espera terminar ao parar', async () => {
    const { provider } = whisper(async () => ({ text: ' Salmos 23. ' }));
    await provider.initialize(configuration('whisper'), handlers);
    await provider.start();

    audio.onAudio(Buffer.alloc(1024));
    await provider.stop();

    expect(received).toEqual([
      expect.objectContaining({
        text: 'Salmos 23.',
        final: true,
        provider: 'whisper',
      }),
    ]);
  });

  it('Whisper descarta trechos antigos quando não acompanha a fala', async () => {
    const releases: Array<() => void> = [];
    const { provider, recognizer } = whisper(
      () =>
        new Promise((resolve) => {
          releases.push(() => resolve({ text: 'x' }));
        }),
    );
    await provider.initialize(configuration('whisper'), handlers);
    await provider.start();

    for (let index = 0; index < 8; index += 1) {
      audio.onAudio(Buffer.alloc(1024));
    }
    const stopped = provider.stop();

    for (let index = 0; index < 4; index += 1) {
      await new Promise(setImmediate);
      releases[index]?.();
    }
    await stopped;

    // Um em transcrição mais três na fila.
    expect(recognizer.decodeAsync).toHaveBeenCalledTimes(4);
  });

  it('explica onde instalar um modelo ausente', async () => {
    const { provider } = nemotron();

    await expect(
      provider.initialize(
        configuration('nemotron', join(modelPath, 'nao-existe')),
        handlers,
      ),
    ).rejects.toMatchObject({ code: SpeechErrorCode.MODEL_NOT_FOUND });
    expect(provider.getStatus()).toMatchObject({
      provider: 'nemotron',
      state: SpeechState.ERROR,
    });
  });

  it('o seletor descarrega o motor anterior ao trocar', async () => {
    const vosk = { dispose: jest.fn() } as unknown as VoskSpeechProvider;
    const { provider } = nemotron();
    const selectable = new SelectableSpeechProvider(
      vosk,
      provider,
      whisper(async () => ({ text: '' })).provider,
    );

    await selectable.initialize(configuration('nemotron'), handlers);

    expect(vosk.dispose).toHaveBeenCalled();
    expect(selectable.getStatus().provider).toBe('nemotron');
  });
});
