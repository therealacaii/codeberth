# Como o Codeberth funciona

A janela do aplicativo e a execução das tarefas são independentes. A interface exibe as sessões e envia comandos; o serviço local armazena o histórico e aciona modelos e ferramentas. Assim, dois painéis abertos podem manter rascunhos independentes e usar o mesmo serviço.

| Camada | Responsabilidades | Localização na árvore de trabalho |
|---|---|---|
| Camada desktop | Janelas do Electron, integração com o macOS e o Finder, inicialização do serviço e conexão com ele, empacotamento do aplicativo | `packages/desktop` |
| Interface | Projetos, navegação, editor de mensagens, layout de várias sessões, configurações e localização | `packages/app` |
| Linha do tempo e componentes | Mensagens, resultados das ferramentas, controles e tema | `packages/session-ui`, `packages/ui` |
| Ferramentas da janela | Chat lateral, navegador, arquivos, terminal, revisão no Git, contexto, objetivo, simulador e atualizações | `packages/gui-plugins` |
| Cliente e API | Esquemas, protocolo, API HTTP, requisições do cliente e eventos para atualizar a interface | `packages/schema`, `packages/protocol`, `packages/server`, `packages/client` |
| Execução | Sessões, modelos, permissões, MCP, ferramentas, fila de mensagens e migrações do SQLite | `packages/core`, `packages/ai`, `packages/codemode` |
| CLI | Executável incluído no aplicativo que permite iniciar o serviço | `packages/cli` |

## Da mensagem ao resultado

1. O usuário seleciona um modelo e envia uma mensagem de um painel específico. Os rascunhos dos outros painéis permanecem intactos.
2. O cliente envia a requisição ao serviço com o identificador da sessão. O serviço coloca a requisição na fila e salva o estado.
3. O núcleo seleciona o modelo, as instruções e as ferramentas permitidas para a tarefa. A memória adicionada manualmente é usada conforme as configurações.
4. Os eventos do serviço atualizam a linha do tempo. A partir do resultado, é possível abrir um arquivo, ver as verificações ou revisar a cópia de trabalho. Para perguntar sobre um trecho citado, use o chat lateral.

## Onde os dados ficam armazenados

As sessões e a memória gerenciada pertencem ao serviço. Os anexos estão vinculados a registros no banco de dados e ao armazenamento de arquivos. As regras do projeto ficam no próprio repositório. O aplicativo Codeberth tem um perfil de interface próprio. Ao se conectar a um serviço compartilhado e compatível do OpenCode, o usuário pode ver o histórico desse serviço. Armazenar o histórico localmente não significa que a geração funcione offline: o processamento das requisições depende do provedor do modelo escolhido.

## Compilação e verificações

A árvore de trabalho é um monorepositório TypeScript com workspaces do Bun. A versão base do Bun é a 1.4.4. O Vite compila a interface em SolidJS, o electron-vite compila as partes do aplicativo desktop e o electron-builder gera o pacote para macOS e a imagem DMG. A CLI vem incluída na distribuição desktop. O usuário não precisa compilá-la separadamente.

<a name="compare-with-opencode"></a>

## Como verificar as diferenças em relação ao OpenCode

A base é o OpenCode `v2.5.0` (`e6b216fd824d02493c7696e0dd012ddead3e6135`), e o estado do fork usado na comparação é `1d3c5c7a5883dcb66238f23be636a6bc8253f95a`. O histórico público do Codeberth começa com um commit próprio, por isso a comparação é feita entre duas árvores:

```sh
git fetch --no-tags https://github.com/anomalyco/opencode.git refs/tags/v2.5.0
base=$(git rev-parse 'FETCH_HEAD^{commit}')
fork=1d3c5c7a5883dcb66238f23be636a6bc8253f95a # или HEAD для текущего среза
git diff --shortstat "$base" "$fork"
git diff --name-status "$base" "$fork"
git diff "$base" "$fork" -- packages/cli packages/core packages/protocol packages/server
```

| Área | Arquivos | Por onde começar a revisão |
|---|---:|---|
| `packages/app` | 149 | Navegação, layout das sessões, editor e configurações |
| `packages/gui-plugins` | 60 | Chat lateral, revisão no Git, simulador e notificações |
| `packages/desktop` | 44 | Importação, perfil do aplicativo, inicialização do serviço e empacotamento |
| `packages/core` | 23 | Memória, instruções, sessões e provedores |
| `packages/client`, `packages/protocol`, `packages/schema`, `packages/server` | 22 | Contratos HTTP, manipuladores, esquema de erros e cliente gerado |
| `packages/session-ui`, `packages/ui` | 20 | Linha do tempo, componentes e tema |
| `packages/cli`, `packages/plugin`, `packages/util` | 3 | Auxiliar do simulador, contrato dos plugins e formato da versão |
| Fora de `packages/` | 87 | Documentação, imagens, configurações de compilação e workflows removidos do upstream |

**CLI.** O Codeberth é um fork do monorepositório do OpenCode. Seu [script de compilação da CLI](../packages/cli/script/build.ts) gera o binário a partir da mesma árvore usada para compilar o aplicativo. O Electron inclui `opencode-cli` e `opencode-cli.version` nos [recursos do aplicativo](../packages/desktop/electron-builder.config.ts). Nesse estado do fork, `packages/cli/src` é idêntico ao upstream. A única diferença em `packages/cli` é o [plugin auxiliar do simulador](../packages/cli/script/preview-simulator-agent/index.ts). O serviço compilado inclui as alterações no núcleo e no servidor; a distribuição não precisa de um patch para o binário já compilado nem de um wrapper para uma instalação existente do OpenCode.

**Testes.** A comparação mostra 10 arquivos adicionados, 42 alterados e 1 removido nos padrões `*.test.*` / `*.spec.*`. Esses números são contagens de arquivos; o percentual de cobertura não foi publicado. Exemplos: [chats lado a lado e restauração de rascunhos](../packages/app/e2e/regression/new-navigation.spec.ts), [isolamento de perguntas no chat lateral](../packages/app/e2e/regression/btw-sidebar.spec.ts), [continuação após erro do provedor](../packages/app/e2e/regression/timeline-stream.spec.ts), [teste de componente do divisor](../packages/app/component-tests/resize-handle.spec.ts), [memória do projeto](../packages/core/test/personal-memory.test.ts), [importação de chats](../packages/desktop/src/main/files/chat-import.test.ts) e [verificação de atualizações](../packages/gui-plugins/src/updater/codeberth.test.ts).

**Linters, verificação de tipos e CI.** Na raiz do repositório, execute `bun install --frozen-lockfile`, depois `bun run check` (inclui Oxlint, ast-grep e a verificação de tipos dos pacotes via Turbo) e `bun run lint:changed "$base"` para os arquivos TypeScript alterados da interface gráfica. Os testes unitários são executados nos diretórios dos pacotes, por exemplo, com `cd packages/core && bun test test/personal-memory.test.ts`. O repositório público não tem GitHub Actions configurado. Com o Husky instalado, o [hook de pre-push](../.husky/pre-push) executa o linter nos arquivos alterados e roda a verificação geral. A compilação da versão e a verificação de que o aplicativo distribuído no DMG abre em um perfil separado são feitas localmente. Não foi publicada uma execução completa de todos os testes do upstream.

[Voltar à visão geral do Codeberth](readme/README.br.md)
