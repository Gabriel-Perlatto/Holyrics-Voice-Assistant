# Interface do pregador

## Escopo atual

A rota `/preacher` permite selecionar manualmente:

1. livro;
2. capítulo;
3. versículo.

O quadro “No telão” mostra o texto lido do Plugin Holyrics (ver
`docs/holyrics.md`); o projeto não armazena texto bíblico. Na Phase 6, ela
recebe eventos locais para sincronizar seleções entre dispositivos.

## Navegação

O frontend consome exclusivamente endpoints HTTP do `BibleModule`:

```txt
GET /api/bible/versions
GET /api/bible/books
GET /api/bible/books/:book/chapters
GET /api/bible/books/:book/chapters/:chapter/verses
POST /api/bible/selection
POST /api/bible/version
PUT /api/bible/versions/visible
```

O frontend não importa dados internos do backend.

Para evitar listas contínuas como fluxo principal, a grade usa paginação:

- 12 livros;
- 20 capítulos;
- 24 versículos por página.

Os botões “Livros” e “Capítulos” retornam às etapas anteriores.

Os livros são exibidos por nome completo, não por abreviação. A grade usa duas
colunas em telas pequenas e quatro em telas maiores para acomodar nomes longos.

Ao selecionar um capítulo, o foco visual do botão é removido antes de mostrar
os versículos. Estilos de `hover` são aplicados somente em dispositivos que
suportam cursor, evitando marca persistente após toque em celulares.

## Versão da Bíblia

A lista vem do Holyrics (selo “Do Holyrics”) ou, sem resposta dele, da lista
padrão (selo “Lista padrão”). Só aparecem as versões marcadas em `/settings`. Tocar numa versão a torna a versão atual para
todos os dispositivos e para os comandos de voz; a escolha é salva no servidor
e sobrevive a reinícios. Se houver um versículo na tela, ele é reapresentado na
nova versão.

## Seleção da passagem

Ao tocar em um versículo, o frontend envia:

```json
{
  "versionId": "nvi",
  "bookId": "joao",
  "chapter": 3,
  "verse": 16
}
```

O backend valida todos os campos e atualiza o contexto bíblico em memória.
Na Phase 9.5, também tenta projetar a passagem com `ShowVerse`.

## Resultado do envio

A interface informa de forma compacta se a passagem foi enviada ao Holyrics,
ficou somente local ou falhou. A seleção local permanece mesmo em falha.

## Sincronização em tempo real

O cliente `public/js/websocket.js` conecta ao namespace `/realtime`.

Ao receber `BIBLE_VERSION_CHANGED`, a tela destaca a nova versão. Ao receber
`BIBLE_CHANGED`, a tela:

- localiza a versão e o livro nos dados já carregados;
- consulta capítulos e versículos pelos endpoints HTTP existentes;
- atualiza o cabeçalho, painéis e botões;
- mantém o fluxo manual disponível.

Na Phase 9, o `BibleNavigationService` também emite esse evento. Por isso,
referências e comandos de próximo/anterior atualizam automaticamente o livro,
capítulo, versículo, paginação e cabeçalho sem clique adicional.

O evento não contém texto bíblico nem dados sensíveis. Consulte
`docs/realtime.md`.
