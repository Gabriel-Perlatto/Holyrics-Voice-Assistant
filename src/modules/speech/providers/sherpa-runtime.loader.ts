import { Injectable } from '@nestjs/common';
import type {
  SherpaRuntime,
  SherpaRuntimeLoader,
} from '../interfaces/sherpa-runtime.interface';

@Injectable()
export class NodeSherpaRuntimeLoader implements SherpaRuntimeLoader {
  load(): SherpaRuntime {
    try {
      return require('sherpa-onnx-node') as SherpaRuntime;
    } catch (error) {
      const detail =
        error instanceof Error ? error.message : 'erro desconhecido';

      throw new Error(
        `A biblioteca sherpa-onnx não pôde ser carregada: ${detail}`,
      );
    }
  }
}
