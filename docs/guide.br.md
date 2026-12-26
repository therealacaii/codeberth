# Instalação e primeira execução

**[Codeberth 2.5.0 (23) · macOS · Apple Silicon](https://github.com/therealacaii/codeberth/releases/tag/2.5.0-codeberth.23)** · [SHA256SUMS](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.23/SHA256SUMS)

<a id="mobile"></a>

O Codeberth é compatível com o aplicativo móvel do OpenCode. No Mac, abra as configurações de emparelhamento do Codeberth e escaneie o código QR com o OpenCode no celular.

Sem Developer ID nem notarização da Apple. Serviços na nuvem podem exigir conta, chave e pagamento. GitHub é opcional. O histórico fica no dispositivo. A nuvem recebe o pedido e o contexto. As regras de acesso podem exigir confirmação.

1. Na versão escolhida, baixe o arquivo no formato `Codeberth-2.5.0-23-arm64.dmg`. Os arquivos *Source code* não são instaladores.
2. Abra a imagem de disco e arraste o Codeberth para a pasta “Aplicativos”. Ejete a imagem e abra o aplicativo pela pasta “Aplicativos”.
3. Se o macOS bloquear a primeira execução, verifique a origem do download. Para permitir a abertura desse aplicativo específico, acesse “Ajustes do Sistema → Privacidade e Segurança”.
4. Abra a pasta do projeto e escolha um provedor disponível e um modelo. Você pode começar com um chat vazio ou importar conversas existentes.

## Configuração do simulador de iOS

Abra o painel do simulador ao lado do chat. Se ainda não tiver o Xcode, clique em “Instalar o Xcode pela App Store”, depois abra o Xcode e conclua a configuração. Se apenas as Command Line Tools estiverem selecionadas, selecione a instalação completa do Xcode em Xcode → Settings → Locations. No Codeberth, clique em “Atualizar lista de dispositivos” e depois em “Instalar ferramentas do simulador”. Se necessário, baixe o ambiente de execução do iOS pelo painel e selecione um dispositivo.

[Google AI Ultra · Usage](subscriptions.en.md#providers) · [Assinaturas e limites](readme/README.en.md#limits)

## Janela de trabalho

[Pastas de chats](readme/README.en.md#folders) · `/btw` — Anexe arquivos, tente de novo após uma falha de rede ou continue em outro chat. O rascunho fica na lateral.

Selecione um projeto na navegação e descreva a tarefa. Se a sua dúvida for sobre um trecho da resposta, selecione-o e faça uma pergunta no chat lateral. Para trabalhar em outra tarefa em paralelo, selecione “Abrir ao lado” na sessão correspondente. A conversa é separada, mas as duas tarefas podem trabalhar nos mesmos arquivos: confira a branch e o diretório antes de fazer alterações.

Quando o agente terminar, abra o resumo das verificações e a opção “Ver alterações”. O diff local mostra a cópia de trabalho, enquanto a lista de PRs vem dos links da sessão selecionada. São fontes diferentes: a existência de um PR não significa que todas as alterações locais já foram enviadas ao GitHub.

<a name="import"></a>

## Migração de dados

No assistente da primeira execução ou pelo comando de migração na paleta, selecione a origem e o projeto de destino. É possível importar o histórico do Claude Code, Codex, Kimi Code CLI, OpenCode, Gemini CLI, Cursor e Antigravity, além de JSON portátil. O assistente lê os formatos locais compatíveis. Se você repetir a importação, as conversas que o assistente reconhecer não serão adicionadas de novo.

Migrar chats, notas de memória e regras do projeto são operações distintas. Na prévia do contexto, marque os registros desejados. Você pode editar uma nota antes de salvá-la. Importar notas não faz com que elas sejam enviadas automaticamente ao modelo.

- **Regras do repositório:** “Configurações → Projetos → projeto desejado → Geral”. As alterações são salvas no arquivo de regras do projeto e podem ser incluídas no Git.
- **Memória pessoal e do projeto:** seção de personalização nas configurações. Confira o escopo de cada registro e habilite o uso da memória apenas para as notas que deseja enviar ao modelo.
- **Histórico compartilhado do OpenCode:** se você se conectar ao mesmo serviço local, não precisará migrar as sessões manualmente. O histórico pertence ao serviço, mas o Codeberth tem seu próprio perfil de interface.

## Atualização do aplicativo

Na implementação local, o Codeberth verifica se há novas versões na própria página de releases do GitHub ao iniciar e, se a verificação automática estiver ativada, a cada 10 minutos. Para verificar manualmente: **Configurações → Geral → Atualizações**.

Quando houver uma versão mais recente com uma imagem de disco compatível, selecione **“Baixar atualização”**. Após o download, feche o Codeberth e substitua o aplicativo na pasta “Aplicativos”. A primeira versão não inclui instalação automática com reinicialização. Atualizar o OpenCode original também não atualiza o Codeberth.app: o aplicativo precisa de uma versão própria do Codeberth.

[Voltar à visão geral do Codeberth](readme/README.en.md)
