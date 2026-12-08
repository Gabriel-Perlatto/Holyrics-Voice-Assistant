# Speech providers e modelos locais

## Escopo atual

A Phase 7 implementa reconhecimento local de fala com Vosk. O sistema captura
áudio no computador do servidor, entrega PCM ao provider e publica texto
parcial ou final.

Não existe interpretação de comandos, intenção, referência bíblica, controle
do Holyrics ou lógica de louvor nesta fase.

## Estrutura de diretórios

O local oficial para modelos mantidos junto à instalação é:

```text
models/
├── pt-BR/
│   └── vosk-model-small-pt-0.3/
├── en-US/
│   └── nome-do-modelo/
└── README.md
```

Os diretórios de idioma usam códigos BCP 47 (`pt-BR`, `en-US`). O diretório do
modelo preserva preferencialmente o nome publicado pelo fornecedor, facilitando
identificar sua origem e versão.

## Como instalar um modelo

Não existe download ou cópia automática.

1. Obtenha o diretório completo do modelo por uma fonte confiável ou pelo
   projeto legado.
2. Copie-o manualmente para o diretório do idioma. Para o artefato legado
   citado no planejamento, o caminho recomendado é
   `models/pt-BR/vosk-model-small-pt-0.3`.
3. Abra `/settings`.
4. Informe o caminho relativo, por exemplo
   `models/pt-BR/vosk-model-small-pt-0.3`, e salve.
5. Confirme o status “Diretório encontrado”.

Também é possível reutilizar o modelo sem copiá-lo. Nesse caso, informe seu
caminho absoluto na tela. Caminhos relativos são resolvidos a partir da raiz
do projeto.

O SettingsModule confirma que o caminho é um diretório. Ao inicializar o
Speech Provider, a estrutura interna também é validada antes de carregar o
modelo.

## Modelos conhecidos

| Idioma | Modelo | Estado neste projeto |
| --- | --- | --- |
| `pt-BR` | `vosk-model-small-pt-0.3` | Carregamento real e ciclo de captura validados em 20 de junho de 2026 |
| `en-US` | Nenhum definido | Diretório reservado para suporte futuro |

O teste real confirmou inicialização, captura e parada. Não houve teste de fala
controlada nesta execução; portanto, precisão e qualidade da transcrição ainda
dependem de validação manual com o microfone da instalação.

## Adição de idiomas

Para preparar outro idioma:

1. crie `models/<código-BCP-47>/`;
2. adicione um `.gitkeep` caso o diretório vazio deva existir no repositório;
3. coloque o modelo manualmente dentro dele;
4. configure o caminho em `/settings`;
5. documente o modelo efetivamente validado quando houver um provider capaz de
   carregá-lo.

Os arquivos de modelo são ignorados pelo Git independentemente do idioma.

## Provider implementado

`VoskSpeechProvider` implementa o contrato `SpeechProvider`:

- `initialize()` valida microfone e modelo e carrega o Vosk;
- `start()` inicia captura e transcrição;
- `stop()` encerra a captura, mantendo o modelo carregado;
- `getStatus()` retorna estado seguro para a interface;
- `dispose()` libera captura, reconhecedor e modelo.

Toda chamada ao pacote `vosk` está isolada no provider e no loader associado.
O `SpeechService` recebe somente transcrições genéricas.

O modelo legado é reconhecido pela presença de:

```text
final.mdl
HCLr.fst
Gr.fst
mfcc.conf
```

Também é aceita a estrutura Vosk atual com:

```text
am/final.mdl
conf/mfcc.conf
graph/HCLG.fst
```

## Corte proativo de segmento (Phase 9.12)

O Vosk/Kaldi decide sozinho quando fechar uma frase (silêncio detectado =
transcrição final). Em fala contínua e sem pausas — comum em pregações —,
esse fechamento natural pode demorar muito para acontecer. Nesses casos, o
reconhecedor interno degrada e as últimas palavras antes de um corte forçado
saem transcritas incorretamente.

Para evitar isso, o `VoskSpeechProvider` mantém um temporizador de segmento:
sempre que existe uma transcrição parcial em andamento, um temporizador de
`MAX_SEGMENT_DURATION_MS` (12 segundos) é agendado. Se nenhuma transcrição
final natural acontecer antes disso, o provider chama `recognizer.finalResult()`
proativamente — o mesmo método já usado ao parar a captura —, emite o
resultado como transcrição final e reinicia a contagem para o próximo
segmento. Uma transcrição final natural sempre cancela o temporizador
pendente.

Esse corte proativo pode, por sua vez, partir um comando de voz entre dois
segmentos (ex.: o verbo de ação em um segmento, a referência bíblica no
seguinte). O `CommandService` trata esse caso — consulte
[`docs/command-interpreter.md`](command-interpreter.md#junção-de-borda-entre-segmentos-phase-912).

## Tratamento de falhas na interpretação (Phase 10)

`SpeechService.handleTranscription()` dispara `CommandService.identify()`
para cada transcrição final sem bloquear a captura de áudio seguinte. Até a
Phase 10 essa chamada não tinha `await` nem tratamento de erro: uma falha
inesperada em qualquer ponto do pipeline de interpretação (parser, guard de
intenção, navegação ou projeção no Holyrics) resultava numa rejeição de
Promise não tratada, sem log e sem aviso ao usuário.

Agora a chamada trata a rejeição explicitamente: registra um erro no log do
`SpeechService` e emite `SYSTEM_ERROR` com `source: "speech"` e uma mensagem
segura para o usuário. A captura de áudio continua normalmente; apenas
aquele comando específico é perdido.

## Motores selecionáveis (Phase 10.5)

O motor é escolhido em `/settings`. Depois de trocar, salve, pare a captura e
inicie novamente. Só um motor fica carregado por vez.
`SelectableSpeechProvider` repassa as chamadas ao motor escolhido, e o restante
do sistema continua recebendo apenas transcrições genéricas.

| Motor | Provider | Como transcreve |
| --- | --- | --- |
| `vosk` (padrão) | `VoskSpeechProvider` | Enquanto a pessoa fala |
| `nemotron` | `NemotronSpeechProvider` | Enquanto a pessoa fala |
| `whisper` | `WhisperSpeechProvider` | Ao fim de cada trecho detectado |

Os dois últimos usam `sherpa-onnx-node`. A instalação dos modelos está em
[`models/README.md`](../models/README.md). Uma frase é fechada após uma pausa
ou, sem pausa, após cerca de 12 segundos.

Medições de 8 de dezembro de 2026 num Intel i5-1135G7, sem placa de vídeo, com
15 segundos de voz sintética:

| Motor | Tempo de processamento / duração do áudio | Memória do processo |
| --- | --- | --- |
| Nemotron | 0,22 | cerca de 1 GB |
| Whisper turbo | 0,44 | cerca de 1,6 GB |

Limitações:

- a precisão em português **ainda não foi validada com voz humana**; com a voz
  sintética, o Whisper acertou a maior parte e o Nemotron não;
- o Whisper não mostra texto parcial e, se o computador não acompanhar a fala,
  descarta o trecho mais antigo da fila e registra um aviso no log;
- o Whisper pode inventar texto a partir de música ou ruído;
- os modelos têm licenças próprias (o Nemotron é publicado como OpenMDW-1.1) e
  não são distribuídos por este repositório.

## Captura de áudio

O backend usa `ffmpeg` para produzir PCM `s16le`, mono, a 16 kHz:

- Linux: PulseAudio/PipeWire (`-f pulse`);
- Windows: DirectShow (`-f dshow`);
- macOS: AVFoundation (`-f avfoundation`).

No Linux, `pactl` lista as fontes reais e ignora fontes de monitor de saída. O
valor salvo em `microphone` deve ser o ID retornado por
`GET /api/speech/microphones`. Se o dispositivo desaparecer, o encerramento do
processo de captura gera `SYSTEM_ERROR` e `SPEECH_STOPPED`.

`ffmpeg` e, no Linux, `pactl` são pré-requisitos do sistema operacional.

## Instalação do binding Vosk

O binding Node oficial `vosk@0.3.39` usa `ffi-napi`, uma dependência nativa
antiga. Ele é uma dependência opcional para que problemas do binding não
derrubem o restante da aplicação.

Instalação recomendada:

```bash
npm install
npm run install:vosk
```

O segundo comando usa os binários N-API distribuídos pelo pacote e evita uma
recompilação incompatível em algumas combinações recentes de Node, npm e
caminhos com espaços.

Se o binding não estiver disponível, o endpoint retorna erro claro
`VOSK_UNAVAILABLE`; o NestJS, as interfaces manuais e os demais módulos
continuam funcionando.

## Endpoints

```text
GET  /api/speech/status
GET  /api/speech/microphones
POST /api/speech/initialize
POST /api/speech/start
POST /api/speech/stop
```

## Eventos próprios do Speech Module

- `SPEECH_STARTED`;
- `SPEECH_STOPPED`;
- `TRANSCRIPTION_RECEIVED`;
- `SYSTEM_ERROR` com origem `speech`.

O Speech Module não interpreta o texto. Na Phase 8, ele encaminha somente
transcrições finais ao `CommandService`, que é responsável por emitir
`COMMAND_IDENTIFIED`. Transcrições parciais não são interpretadas.

## Providers futuros

O provider de fala e o modelo são conceitos independentes:

- o provider adapta uma tecnologia de reconhecimento;
- o modelo é um recurso local selecionado por caminho e idioma;
- a regra de negócio deve depender da futura interface `SpeechProvider`, e não
  diretamente do Vosk;
- validar, carregar e descarregar modelos pertence ao Speech Module;
- o SettingsModule continuará responsável apenas por persistir preferências e
  descrever a disponibilidade do caminho.

Um futuro provider deve receber sua configuração explicitamente, validar a
compatibilidade do conteúdo e produzir transcrições sem acessar controllers,
elementos do frontend, BibleModule ou HolyricsModule.

## Git e distribuição

Modelos costumam ser grandes e podem possuir licenças próprias. Por isso,
`models/**/*` é ignorado, com exceção de `README.md`, diretórios e arquivos
`.gitkeep`. Um colaborador deve instalar o modelo localmente e verificar a
licença do artefato utilizado. Modelos não devem ser forçados para o histórico
do projeto.
