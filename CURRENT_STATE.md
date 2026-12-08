# CURRENT_STATE.md

## Projeto

Holyrics Voice Assistant

## Status Geral

Fase atual: 10.7 (Acompanhar o Telão)

## Fases concluídas

- Phase 0 — Foundation
- Phase 1 — Local Network and QR Code
- Phase 2 — Settings MVP
- Phase 3 — Holyrics Integration MVP
- Phase 4 — Bible Data and Version Support
- Phase 5 — Preacher Interface MVP
- Phase 5.5 — Holyrics Authentication & Real API Integration
- Phase 6 — Realtime Events MVP
- Phase 6.5 — Speech Infrastructure Preparation
- Phase 7 — Speech Recognition MVP
- Phase 8 — Command Interpreter MVP
- Phase 8.5 — Portuguese Number Normalization
- Phase 9 — Bible Navigation Engine MVP
- Phase 9.5 — Holyrics Bible Projection Integration
- Phase 9.6 — Command Intent Guard
- Phase 9.7 — Command Intent NLP e conexão Holyrics Web
- Phase 9.8 — Sinais de Intenção Determinísticos e Correção de Transcrição
- Phase 9.9 — Repetição como Confirmação
- Phase 9.10 — Palavra de Ativação
- Phase 9.11 — Fuzzy Matching de Nomes de Livros
- Phase 9.12 — Corte Proativo de Segmento e Junção de Borda
- Phase 9.13 — Remoção do Modo Conservador
- Phase 10 — System Hardening: falha silenciosa corrigida em
  `SpeechService`, logs adicionados a `CommandService`,
  `BibleNavigationService` e `SettingsService`, painel único de status em
  `/settings`
- Phase 10.5 — Nemotron 3.5 e Whisper turbo como opções ao Vosk (precisão
  ainda não validada com áudio real)
- Phase 10.6 — Versões da Bíblia vindas do Holyrics, com troca por toque ou
  voz; lista confirmada no Holyrics 2.29.1
- Phase 10.7 — O `/preacher` acompanha o versículo que está no telão e mostra
  o texto (requer o Plugin Holyrics ligado)

## Módulos existentes

- SystemModule
- SettingsModule
- HolyricsModule
- BibleModule
- RealtimeModule
- SpeechModule
- CommandModule

## Funcionalidades prontas

- QR Code de acesso local no terminal e na tela inicial (com copiar link)
- Configurações persistidas em SQLite
- Integração autenticada com API do Holyrics
- Bible Module com fallback local
- Interface do Pregador
- WebSocket entre NestJS e navegadores
- Eventos em tempo real
- Estrutura de modelos de voz
- Validação de caminho do modelo
- Reconhecimento de voz local com Vosk, Nemotron 3.5 ou Whisper turbo
- Parser determinístico de comandos bíblicos em `pt-BR`
- Referências bíblicas estruturadas com aliases existentes
- Comandos de próximo/anterior versículo e capítulo
- Evento `COMMAND_IDENTIFIED`
- Diagnóstico somente leitura em `/settings`
- Normalização local de números em português de zero a cento e cinquenta
- Ordinais comuns nas formas masculina e feminina
- Referências faladas com números por extenso
- Referências parciais por livro isolado
- Livro e capítulo assumem versículo 1 no comando estruturado
- Tela do pregador com nomes completos dos livros
- Transição visual clara de capítulos para versículos
- Terminal identifica explicitamente o link do menu usado pelo QR Code
- Diagnóstico separado de transcrição original e normalizada
- Navegação bíblica real em memória a partir de comandos identificados
- Transições automáticas entre versículos, capítulos e livros
- Contexto bíblico compartilhado com versão, livro, capítulo e versículo
- Evento `BIBLE_CHANGED` após navegação por comando
- Tela do pregador sincronizada automaticamente com a navegação
- Diagnóstico de referência atual e último comando aplicado
- Projeção de seleções manuais e por voz via ação oficial `ShowVerse`
- Versão bíblica enviada junto da referência ao Holyrics
- Fallback local quando Holyrics não está configurado
- Falhas externas preservam a navegação e emitem erro seguro
- Diagnóstico do último envio ao Holyrics
- Guard de intenção antes da navegação por voz
- Referência bíblica direta sempre executa, sem gatilho nem configuração de
  modo (modo conservador removido na Phase 9.13)
- Referências casuais bloqueadas sem `BIBLE_CHANGED` ou envio ao Holyrics
- Diagnóstico da decisão e do motivo do último comando
- Sinais de intenção determinísticos (`CommandIntentSignalsService`):
  marcadores de citação casual, verbos de ação restritos ao trecho antes da
  referência e negação, sem modelo treinado
- Correção de transcrição (`TranscriptionCorrectionService`) para erros
  comuns do Vosk em palavras-chave do domínio, como "capítulo" transcrito
  como "capeta"
- Reconhecimento de frases de ação como `vamos parar`, `acompanhe comigo em`,
  entre outras, via regras explícitas
- Repetição da mesma referência bíblica embutida numa frase (ou refinamento
  de capítulo para versículo) em até 8 segundos após ser ignorada conta
  como confirmação e executa; uma referência direta já executa de imediato
  desde a Phase 9.13
- Palavra de ativação configurável (`voiceActivationWord`, padrão `sistema`):
  quando dita, executa a referência com prioridade sobre citação casual e
  negação, mesmo sem verbo de ação
- Correção de nomes de livros transcritos com pequenos desvios (ex.:
  "apocaliste" → "apocalipse"), só quando a palavra é seguida por um número
- Corte proativo de segmento no Vosk (12s de fala contínua sem pausa),
  evitando degradação interna do reconhecedor em pregações longas
- Junção de borda entre segmentos: recupera um comando partido entre o fim
  de um segmento e o início do próximo, sem reaproveitar um segmento já
  executado
- Conexão com o Holyrics em dois modos: `local` (host/porta/token) e `web`
  (API key + token, via `https://api.holyrics.com.br/request/<ação>`)
- Persistência e proteção da API key web, sem exposição em `GET /api/settings`
  ou logs
- Painel único "Visão geral do sistema" em `/settings`, resumindo Holyrics,
  captura de voz, tempo real e rede num só lugar

## Limitações atuais

- Nemotron e Whisper ainda não foram avaliados com voz humana em português
- Sem emissão de `COMMAND_EXECUTED`
- Sem polling contínuo do Holyrics
- Sem módulo de louvor
- Números acima de cento e cinquenta não são normalizados
- Ordinais compostos não são normalizados
- O guard depende de regras determinísticas explícitas; frases fora dos
  marcadores e verbos já previstos não são compreendidas como uma IA faria
- A correção de transcrição (palavras-chave) e a de nomes de livros cobrem
  vocabulários fechados pequenos e conservadores
- Não há mais modo configurável: uma referência direta sempre executa, sem
  opção "mais cautelosa" para quem prefira exigir um verbo de ação
- A palavra de ativação é um único termo livre, sem múltiplas palavras
  simultâneas nem detecção por áudio antes da transcrição (nível Vosk)
- A confirmação por repetição não se aplica a comandos relativos
  (próximo/anterior), só a `BIBLE_REFERENCE`
- A correção de nomes de livros exige um número logo depois da palavra; não
  cobre referência de livro isolado, sem capítulo nem versículo
- Risco residual: uma palavra comum seguida de um número por coincidência
  ainda pode ser corrigida para um nome de livro parecido
- A junção de borda olha no máximo 8 palavras do segmento anterior e só uma
  vez (não encadeia três ou mais segmentos)
- Comandos só são processados em transcrições finais; a duração máxima de
  segmento (12s) não é configurável por igreja
- O modo web do Holyrics depende de internet e não é o padrão do projeto

## Modelo disponível

Modelo Vosk português já configurado localmente.

## Próxima fase

Validar os motores de voz com áudio real e depois Phase 11 — Documentation for Open Source

Funcionalidades de louvor permanecem adiadas.
