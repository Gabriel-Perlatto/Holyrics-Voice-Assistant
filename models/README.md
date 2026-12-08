# Modelos de reconhecimento de voz

Esta pasta é o local convencional para modelos locais de reconhecimento de
voz. Os modelos não fazem parte do repositório e devem ser instalados
manualmente.

Use diretórios de idioma no padrão BCP 47:

```text
models/
├── pt-BR/
│   └── vosk-model-small-pt-0.3/
├── en-US/
│   └── nome-do-modelo/
└── README.md
```

Para reutilizar um modelo existente:

1. copie ou mova manualmente o diretório completo do modelo para o idioma
   correspondente; ou
2. mantenha o modelo em outro local e configure seu caminho absoluto em
   `/settings`.

Exemplo recomendado para português:

```text
models/pt-BR/vosk-model-small-pt-0.3
```

Configure esse caminho na tela de Configurações. Caminhos relativos são
resolvidos a partir da raiz do projeto; caminhos absolutos também são aceitos.
O SettingsModule verifica se o caminho é um diretório. Ao inicializar o Speech
Provider, a estrutura do modelo é validada e o Vosk carrega os arquivos
localmente.

O modelo não é baixado automaticamente. Instale também o binding local:

```bash
npm run install:vosk
```

Depois selecione o microfone e use os controles de captura em `/settings`.

Todo conteúdo abaixo de `models/` é ignorado pelo Git, exceto este README e
arquivos `.gitkeep`. Não force a inclusão de modelos, arquivos compactados ou
artefatos derivados no repositório.

## Nemotron 3.5 e Whisper turbo

Esses dois motores não usam o campo de caminho: o modelo precisa estar na
pasta com o nome abaixo, dentro de `models/pt-BR/`. A biblioteca
`sherpa-onnx-node` é instalada pelo `npm install`.

```bash
cd models/pt-BR
```

Nemotron 3.5 (download de 453 MB):

```bash
curl -LO https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-nemotron-3.5-asr-streaming-0.6b-560ms-int8-2026-06-11.tar.bz2
```

```bash
tar -xjf sherpa-onnx-nemotron-3.5-asr-streaming-0.6b-560ms-int8-2026-06-11.tar.bz2
```

Whisper turbo (download de 537 MB) e o detector de voz que ele usa:

```bash
curl -LO https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-whisper-turbo.tar.bz2
```

```bash
tar -xjf sherpa-onnx-whisper-turbo.tar.bz2
```

```bash
curl -L -o sherpa-onnx-whisper-turbo/silero_vad.onnx https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/silero_vad.onnx
```
