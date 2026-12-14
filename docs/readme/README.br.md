<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="../images/codeberth-wordmark.svg">
    <source media="(prefers-color-scheme: dark)" srcset="../images/codeberth-wordmark-dark.gif">
    <img src="../images/codeberth-wordmark-light.gif" width="254" alt="Codeberth">
  </picture>
</p>

Codeberth é uma versão independente do OpenCode Desktop. Trabalhe com IA em dois chats com rascunhos próprios e tire dúvidas ao lado sem interromper a tarefa.

Quando a cota acaba, um modelo compatível pode continuar. Escolha quando trocar, quanto esperar e se permite usar cartões de redefinição.

**[Baixar · macOS · Apple Silicon (arm64) · DMG](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.21/Codeberth-2.5.0-21-arm64.dmg)** · [Codeberth 2.5.0 (21)](https://github.com/therealacaii/codeberth/releases/tag/2.5.0-codeberth.21) · [SHA-256](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.21/SHA256SUMS) · **[Instalação e primeira execução](#start)**

[Русский](../../README.md) · [English](README.en.md) · Português (Brasil) · [Todos os idiomas](README.md)

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/split.gif">
  <img src="../images/split.png" alt="Duas sessões independentes do Codeberth, com destinatários e rascunhos diferentes, na mesma janela">
</picture>

[Assinaturas e limites](#limits) · [Pastas de chats](#folders) · [Recursos](#features) · [Instalação e primeira execução](#start) · [Documentação](#docs)

Uma sessão altera a busca e a outra verifica as rotas: abra as duas lado a lado, mantenha um rascunho em cada uma e confira o PR da outra tarefa sem sair da sessão atual.

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/side-chat.gif">
  <img src="../images/side-chat.png" alt="Conversa paralela sobre uma busca vazia ao lado da tarefa principal no projeto «Atlas»">
</picture>

`/btw` · `+` / `⌘U` · 20 MB — Anexe arquivos, tente de novo após uma falha de rede ou continue em outro chat. O rascunho fica na lateral.

<a name="limits"></a>

## Assinaturas e limites

Só em caso de recusa por cota antes da resposta. A espera exige prazo conhecido (máximo inicial de 15 min). Cartões só para Codex e GLM, um por conta em 24 h. O resgate foi apenas simulado.

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/subscription-strategies.gif">
  <img width="545" src="../images/subscription-strategies.png" alt="Estratégia equilibrada para todos os projetos, com redefinições desativadas. Ações indisponíveis ou não autorizadas são ignoradas.">
</picture>

- **Econômica**: Modelo gratuito → Assinatura → Espera → Redefinição
- **Equilibrada**: Assinatura → Modelo gratuito → Redefinição → Espera
- **Contínua**: Redefinição → Assinatura → Modelo gratuito → Espera
- **Manual**: Modelo gratuito / Assinatura / Espera / Redefinição
- **Personalizada**: ↕ Espera → Assinatura → Modelo gratuito → Redefinição

Padrão: Equilibrada. Os cartões começam desativados em cada estratégia. Você pode escolher ou cancelar. O modo automático reserva um cartão. A troca envia o contexto e pode ter custo. A estimativa da API não é uma cobrança.

Escolha a estratégia por aplicativo, projeto, pasta ou chat. A pasta não autoriza redefinições automáticas. Após a troca, a próxima solicitação volta ao modelo principal.

[Quota GUI · English](../subscriptions.en.md#providers) · [Русский](../subscriptions.md#providers)

<a name="quota"></a>

### Cotas e uso: exemplo

O Codex tem 0% da cota de cinco horas e 58% da semanal disponíveis.

<img width="455" src="../images/quota-limits.png" alt="O Codex tem 0% da cota de cinco horas e 58% da semanal disponíveis.">

Uso diário de tokens em sete dias. A linha amarela mostra a taxa de acertos do cache.

![Uso diário de tokens em sete dias. A linha amarela mostra a taxa de acertos do cache.](../images/quota-usage.png)

<details>
<summary>Cotas disponíveis da OpenAI e da Anthropic.</summary>

![Cotas disponíveis da OpenAI e da Anthropic.](../images/quota-overview.png)

Uso por provedor e custo estimado pela API em amarelo.

![Uso por provedor e custo estimado pela API em amarelo.](../images/quota-models.png)

</details>

O Atlas tem duas redefinições. Feche a janela sem confirmar para não gastar nenhuma.

<img width="510" src="../images/quota-reset.png" alt="O Atlas tem duas redefinições. Feche a janela sem confirmar para não gastar nenhuma.">

<a name="folders"></a>

## Pastas de chats

Agrupe chats sem mover arquivos nem misturar históricos. Compartilhe instruções, objetivo, notas e referências se quiser. Modelo e agente só valem para novos chats. Cada chat pode ter sua estratégia.

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/chat-folders.gif" width="760">
  <img width="295" src="../images/chat-folders.png" alt="Crie a pasta Documentação, mova o chat Guia de busca da pasta Interface e escolha a estratégia econômica para a nova pasta.">
</picture>

[English](../guide.en.md#folders) · [Русский](../guide.md#folders)

## Codeberth 2.5.0 (21)

Consulte limites e renovações quando o provedor informar esses dados. Cada conversa tem seu navegador. Amplie capturas na conversa. Interface em 14 idiomas.

`/btw` · Pastas de chats · Assinaturas e limites · Quota GUI

Melhorias na restauração da janela e revisão dos textos em russo e inglês. [Versões](https://github.com/therealacaii/codeberth/releases)

<a name="start"></a>

## Instalação e primeira execução

Sem Developer ID nem notarização da Apple. Serviços na nuvem podem exigir conta, chave e pagamento. GitHub é opcional. O histórico fica no dispositivo. A nuvem recebe o pedido e o contexto. As regras de acesso podem exigir confirmação.

Abra a imagem de disco e arraste o Codeberth para a pasta “Aplicativos”. Ejete a imagem e abra o aplicativo pela pasta “Aplicativos”. Abra a pasta do projeto e escolha um provedor disponível e um modelo. Você pode começar com um chat vazio ou importar conversas existentes.

> Explique o conteúdo desta pasta e por qual arquivo começar. Não altere nada.

[Instalação e primeira execução](../guide.br.md)

## O que mudou em relação ao OpenCode [v2.5.0](https://github.com/anomalyco/opencode/tree/v2.5.0)

| Quando é útil | O que o Codeberth acrescenta |
|---|---|
| Duas tarefas estão em andamento ao mesmo tempo | Sessões completas lado a lado. Cada uma tem seu próprio editor, destinatário e abas laterais; as larguras dos painéis e os rascunhos são preservados. |
| Você precisa esclarecer um detalhe da resposta, mas já digitou a pergunta principal | Conversa paralela a partir de um trecho selecionado. Você pode levar um único trecho de volta ao rascunho principal sem copiar toda a conversa. |
| O pull request da outra tarefa está pronto | Cartão do PR na própria linha da sessão: veja o status e o link sem trocar de chat. |
| Você está migrando de outra ferramenta | O assistente reúne em um único projeto os chats selecionados de várias fontes. Regras e notas são transferidas separadamente, com prévia. |
| Vários modelos precisam conhecer as regras do projeto | Editor do arquivo de instruções e memória gerenciável com escopos pessoal e de projeto. Você escolhe o que salvar e compartilhar com os modelos. |
| Você está testando um app iOS com um agente | O painel experimental do simulador exibe a tela em tempo real ao lado da conversa. Passar o controle ao agente é uma ação separada. |

A seleção de modelos, a execução de ferramentas, as permissões e o MCP são fornecidos pelo OpenCode. O fork mantém a compatibilidade com o histórico local compartilhado; as principais mudanças estão na área de trabalho, na migração de dados e no gerenciamento de contexto.

O estado da PR não indica se as verificações automáticas do GitHub passaram.

A memória pessoal e do projeto exige a opção experimental `personal_memory` ([English](../guide.en.md#import) · [Русский](../guide.md#перенос-данных))

<a name="docs"></a>

## Documentação

| O que você precisa fazer | Onde consultar |
|---|---|
| Começar a usar, instalar ou atualizar o aplicativo | [Instalação e primeira execução](../guide.br.md) |
| Conhecer as ferramentas da área de trabalho | [Recursos](#features) · [Galeria](#gallery) |
| Migrar conversas, regras e notas | [Importação e memória](../guide.br.md#import) |
| Entender onde ficam o histórico, as configurações e as ferramentas | [Arquitetura, stack e estrutura do projeto](../architecture.br.md) |

[GitHub Issues · Codeberth](https://github.com/therealacaii/codeberth/issues/new/choose) · [Build (EN)](../build.md#english) · [Сборка (RU)](../build.md)

## Para revisão de código

A CLI é compilada a partir do código-fonte desse mesmo fork e distribuída junto com o aplicativo. O repositório público não tem GitHub Actions para o Codeberth; os linters, a verificação de tipos e os testes selecionados são executados localmente. O percentual de cobertura não foi publicado.

[Mapa das mudanças, comandos para comparação e links para os testes](../architecture.br.md#compare-with-opencode)

<a name="features"></a>

## Recursos

### Projetos e tarefas em paralelo

- Encontre uma sessão pela busca, abra uma sessão recente ou fixe um projeto. A seção «Em andamento» reúne tarefas ativas e resultados ainda não vistos; o filtro «Aguardando resposta» ajuda a encontrar solicitações que dependem de uma decisão.
- Abra uma sessão ao lado da atual. Cada painel tem seu próprio chat, campo de entrada, rascunho e abas laterais. Arraste o divisor para ajustar a largura. Em uma janela estreita, você ainda pode alternar entre os painéis abertos; ao alargar a janela, a disposição anterior é restaurada.
- Confira o destinatário da mensagem ao lado do editor. A branch e a cópia de trabalho ajudam a distinguir duas tarefas no mesmo repositório. Abrir um chat lado a lado não cria, por si só, uma nova cópia de trabalho do Git.

### Conversas, objetivos e esclarecimentos

- Conduza a conversa principal com o agente, escolha o modelo e anexe contexto. Para definir uma tarefa como objetivo, ative a opção antes de enviar. Você pode pausar, retomar ou limpar o objetivo.
- Selecione um trecho da resposta e faça uma pergunta sobre a citação ou abra um chat paralelo com o comando `/btw`. As conversas paralelas têm histórico e rascunhos próprios. Você pode levar o trecho desejado da resposta para o rascunho principal: o texto já digitado é preservado, e você decide quando enviar.
- Depois de uma resposta, você pode aceitar a sugestão de próxima mensagem. Após uma falha de rede, a ação «Continuar» retoma a solicitação sem reenviar o mesmo texto.
- Acompanhe o andamento no feed, incluindo os comentários intermediários. Plano, tarefas, contexto e artefatos ficam disponíveis sob demanda, sem ocupar espaço ao lado do editor o tempo todo.

### Arquivos, verificações e GitHub

- Acesse as alterações da cópia de trabalho a partir do resumo do resultado. A visão geral mostra a branch, a base de comparação, a lista de arquivos e as linhas adicionadas e removidas. Um comentário sobre uma linha continua vinculado ao arquivo de origem e ao diff.
- O resumo de verificações ao lado da resposta mostra os comandos e seus resultados. Assim, dá para distinguir uma verificação que foi executada de outra que o agente apenas sugeriu executar.
- Os links de pull requests são agrupados **por sessão**. Você pode conferir o PR da outra tarefa diretamente na navegação. Links repetidos aparecem uma só vez; quando os metadados estão disponíveis, é possível ver se o PR está aberto, fechado ou já foi integrado.
- Para arquivos locais, você pode ir até o arquivo de origem e usar as ações do Finder. No painel lateral, você pode abrir um arquivo, o terminal ou o navegador; links para arquivos do GitHub Releases permitem fazer o download.

### Instruções, memória e migração de outras ferramentas

- O editor do projeto permite abrir um `AGENTS.md` existente, usar `CLAUDE.md` como alternativa compatível ou criar regras. Se o arquivo for alterado externamente, o editor avisa sobre o conflito.
- As notas da memória podem ser pessoais ou vinculadas ao projeto. É possível desativar o envio dessas notas ao modelo. Você pode editar, aceitar ou rejeitar uma sugestão extraída da conversa; a sugestão por si só não grava nada.
- O assistente de migração aceita históricos do Claude Code, Codex, Kimi Code CLI, OpenCode, Gemini CLI, Cursor e Antigravity, além do formato JSON portátil compatível. A memória e as instruções são selecionadas separadamente na prévia. [Como funciona a migração →](../guide.br.md#import)

**Assistente de migração de chats.** Duas conversas foram selecionadas para o projeto «Atlas»: uma do Claude Code e outra do Codex. O chat do Cursor ficará fora da importação.

![Assistente de migração de chats: pasta de destino, três fontes e duas conversas selecionadas](../images/chat-import.png)

**Memória do projeto.** A prévia do «Atlas» mostra uma nota geral e duas do projeto. A marcação «Será incluída na solicitação» indica quais notas o modelo vai receber.

![Configurações de memória com o projeto «Atlas» selecionado e os escopos das notas](../images/project-memory.png)

### Ferramentas de desenvolvimento e simulador de iOS

- O cliente usa os recursos do OpenCode: provedores de modelos, agentes, ferramentas, permissões, plugins e servidores MCP. A disponibilidade de cada integração depende das configurações do serviço.
- O painel experimental do iOS Simulator mostra o dispositivo ao lado do chat: você pode escolher o dispositivo e a versão do iOS, ver a tela em tempo real e interagir com toques e gestos de deslizar. São necessários o macOS, o Xcode e o ambiente de execução do simulador. O controle pelo agente é ativado separadamente para o dispositivo selecionado e exige que a integração esteja configurada.

**Simulador ao lado do chat.** À esquerda, a conversa sobre o teste de gestos no projeto «Atlas»; à direita, um iPhone 17 com o aplicativo de teste em execução. Acima da tela do dispositivo, aparece o botão «Passar o controle ao agente».

![Codeberth com o tema «Rosa empoeirado»: chat sobre testes de toque e tela do simulador de iPhone 17 com iOS 27.2 no painel ao lado](../images/ios-simulator.png)

<a name="gallery"></a>

## Galeria

As capturas foram feitas com o tema padrão do Codeberth, «Rosa empoeirado», no projeto fictício «Atlas». Na sessão principal, a conversa é sobre a busca no catálogo; na sessão ao lado, sobre as rotas. A primeira imagem do README mostra os dois editores, e mais acima aparece a conversa paralela, com seu próprio campo de entrada.

**PR da outra tarefa.** O cartão do PR da sessão «Rotas do catálogo» está aberto, enquanto o rascunho da pergunta sobre a busca permanece na sessão atual.

![Visualização do pull request do chat ao lado a partir da lista de sessões](../images/pull-requests.png)

**Sessão principal.** A resposta do agente, o resultado do trabalho e a próxima pergunta no rascunho.

![Chat «Busca no catálogo» com um plano de alterações e uma mensagem ainda não enviada](../images/session.png)

**Revisão da cópia de trabalho.** A resposta permanece à esquerda; à direita, aparecem a branch, a base de comparação e o arquivo alterado.

![Painel de alterações do Git para src/catalog/search.ts ao lado da conversa sobre a tarefa](../images/review.png)

## Tecnologias

| Componente | Implementação |
|---|---|
| Aplicativo desktop | Electron, electron-vite, electron-builder |
| Interface | TypeScript, SolidJS, Vite, componentes compartilhados do OpenCode |
| Serviço e ferramentas | Bun, Effect, CLI do OpenCode com as alterações do Codeberth |
| Dados locais | SQLite, Drizzle ORM; configurações da interface no perfil do aplicativo |
| Verificações | Bun Test, Playwright, cenários isolados do Chromium e do Electron |
| Distribuição | Imagem DMG para Apple Silicon; canal de lançamentos do Codeberth: GitHub Releases |

[Mais sobre as camadas do aplicativo e as verificações →](../architecture.br.md)

## Origem e licença

O autor do fork é [Maksim Ziryanov (ACAII)](https://github.com/therealacaii). A base original é o OpenCode; as correções posteriores são incorporadas separadamente. Projeto original e seus colaboradores: [anomalyco/opencode](https://github.com/anomalyco/opencode). [Licença MIT](../../LICENSE).
