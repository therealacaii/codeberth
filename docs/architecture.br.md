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

[Build, test and contribute (EN)](build.md#english) · [Русский](build.md)

A árvore de trabalho é um monorepositório TypeScript com workspaces do Bun. A versão base do Bun é a 1.4.4. O Vite compila a interface em SolidJS, o electron-vite compila as partes do aplicativo desktop e o electron-builder gera o pacote para macOS e a imagem DMG. A CLI vem incluída na distribuição desktop. O usuário não precisa compilá-la separadamente.

<a name="compare-with-opencode"></a>

## Como verificar as diferenças em relação ao OpenCode

A base é o OpenCode `v2.5.0` (`e6b216fd824d02493c7696e0dd012ddead3e6135`), e o estado do fork usado na comparação é `3683d553b8c7b7bc4db2b8238abfe1c35f9e3c9e`. O histórico público do Codeberth começa com um commit próprio, por isso a comparação é feita entre duas árvores:

```sh
git fetch --no-tags https://github.com/anomalyco/opencode.git refs/tags/v2.5.0
base=$(git rev-parse 'FETCH_HEAD^{commit}')
fork=3683d553b8c7b7bc4db2b8238abfe1c35f9e3c9e
git diff --shortstat "$base" "$fork"
git diff --name-status "$base" "$fork"
git diff "$base" "$fork" -- packages/cli packages/core packages/protocol packages/server
```

[CLI](../packages/cli/script/build.ts) · [Desktop](../packages/desktop/electron-builder.config.ts) · [Quota GUI](../script/quota-gui-staging/README.md) · [Tests](build.md#tests)

[Voltar à visão geral do Codeberth](readme/README.br.md)
