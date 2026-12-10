<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/codeberth-wordmark.svg">
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/codeberth-wordmark-dark.gif">
    <img src="docs/images/codeberth-wordmark-light.gif" width="254" alt="Codeberth">
  </picture>
</p>

<p align="center">Codeberth est un fork d’<a href="https://github.com/anomalyco/opencode">OpenCode Desktop</a> pour mener plusieurs tâches dans le même projet.</p>

<p align="center">
  <a href="https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.19/Codeberth-2.5.0-19-arm64.dmg">Codeberth 2.5.0 (19) · DMG · Apple Silicon</a> ·
  <a href="https://github.com/therealacaii/codeberth/releases/tag/2.5.0-codeberth.19">Version et SHA-256</a>
</p>

<p align="center">
  <a href="README.en.md">English</a> |
  <a href="README.zh.md">简体中文</a> |
  <a href="README.zht.md">繁體中文</a> |
  <a href="README.ko.md">한국어</a> |
  <a href="README.de.md">Deutsch</a> |
  <a href="README.es.md">Español</a> |
  <a href="README.fr.md">Français</a> |
  <a href="README.it.md">Italiano</a> |
  <a href="README.da.md">Dansk</a> |
  <a href="README.ja.md">日本語</a> |
  <a href="README.pl.md">Polski</a> |
  <a href="README.md">Русский</a> |
  <a href="README.bs.md">Bosanski</a> |
  <a href="README.ar.md">العربية</a> |
  <a href="README.no.md">Norsk</a> |
  <a href="README.br.md">Português (Brasil)</a> |
  <a href="README.th.md">ไทย</a> |
  <a href="README.tr.md">Türkçe</a> |
  <a href="README.uk.md">Українська</a> |
  <a href="README.bn.md">বাংলা</a> |
  <a href="README.gr.md">Ελληνικά</a> |
  <a href="README.vi.md">Tiếng Việt</a>
</p>

![Deux sessions Codeberth indépendantes, avec des destinataires et des brouillons distincts, dans une même fenêtre](docs/images/split.png)

Une session modifie la recherche, l’autre vérifie les routes : ouvrez-les côte à côte, gardez un brouillon dans chacune et consultez la PR de l’autre tâche sans quitter la session en cours.

## Ce qui a changé par rapport à OpenCode v2.5.0

| Dans quelle situation ? | Ce que Codeberth ajoute |
|---|---|
| Deux tâches avancent en parallèle | Des sessions complètes côte à côte. Chacune a son éditeur, son destinataire et ses onglets latéraux ; la largeur des volets et les brouillons sont conservés. |
| Vous voulez approfondir un point d’une réponse, mais votre question principale est déjà rédigée | Une conversation latérale à partir d’un passage sélectionné. Vous pouvez en insérer un seul extrait dans le brouillon principal, sans y recopier tout l’échange. |
| La pull request de l’autre tâche est prête | Une fiche de PR directement sur la ligne de la session : consultez son état et son lien sans changer de conversation active. |
| Vous quittez un autre outil | Un assistant regroupe dans un même projet les conversations sélectionnées dans plusieurs sources. Les règles et les notes sont transférées séparément, avec un aperçu. |
| Plusieurs modèles doivent connaître les règles du projet | Un éditeur de fichier d’instructions et une mémoire configurable, avec des espaces personnel et projet. Vous choisissez ce qui est conservé et transmis aux modèles. |
| Vous testez une application iOS avec un agent | Un volet expérimental affiche l’écran du simulateur en direct à côté de la conversation. Donner la main à l’agent est une action distincte. |

OpenCode prend en charge le choix des modèles, l’exécution des outils, les autorisations et MCP. Le fork reste compatible avec l’historique local partagé ; ses principales modifications concernent l’espace de travail, la migration des données et la gestion du contexte.

![Une question de suivi sur une recherche vide, à côté de la tâche principale du projet « Atlas »](docs/images/side-chat.png)

## Documentation

| Ce que vous voulez faire | Où trouver l’information |
|---|---|
| Prendre en main, installer ou mettre à jour l’application | [Installation et premier lancement](docs/guide.fr.md) |
| Découvrir les outils de l’espace de travail | [Fonctionnalités](#features) · [Galerie](#gallery) |
| Transférer les conversations, les règles et les notes | [Importation et mémoire](docs/guide.fr.md#import) |
| Comprendre où se trouvent l’historique, les paramètres et les outils | [Architecture, pile technique et structure du projet](docs/architecture.fr.md) |

## Pour la revue de code

Le fork est basé sur [OpenCode v2.5.0](https://github.com/anomalyco/opencode/tree/v2.5.0). Sur [l’instantané vérifié de `main`](https://github.com/therealacaii/codeberth/tree/1d3c5c7a5883dcb66238f23be636a6bc8253f95a), l’écart est de **408 fichiers, +15 235 / −10 693 lignes**. Le décompte inclut la documentation, les tests, le client généré et les workflows supprimés du projet amont.

La CLI est compilée à partir du code source de ce même fork et livrée avec l’application. Le dépôt public ne contient pas de workflows GitHub Actions pour Codeberth ; les linters, la vérification des types et certains tests sont exécutés localement. Le taux de couverture des tests n’est pas publié.

[Vue d’ensemble des modifications, commandes de comparaison et liens vers les tests](docs/architecture.fr.md#compare-with-opencode)

<a name="features"></a>

## Fonctionnalités

### Projets et tâches en parallèle

- Retrouvez une session avec la recherche, ouvrez une session récente ou épinglez un projet. La section « En cours » regroupe les tâches actives et les résultats non consultés ; le filtre « À traiter » permet de retrouver les demandes en attente d’une décision.
- Ouvrez une session à côté de la session en cours. Chaque volet a sa propre conversation, son champ de saisie, son brouillon et ses onglets latéraux. Déplacez le séparateur pour ajuster la largeur. Dans une fenêtre étroite, vous pouvez toujours basculer entre les volets ouverts ; la disposition est rétablie lorsque vous élargissez la fenêtre.
- Vérifiez le destinataire du message à côté de l’éditeur. La branche et la copie de travail permettent de distinguer deux tâches dans un même dépôt. Ouvrir une conversation côte à côte ne crée pas à lui seul une nouvelle copie de travail Git.

### Conversations, objectifs et questions de suivi

- Discutez avec l’agent dans la conversation principale, choisissez un modèle et joignez du contexte. Pour définir une tâche comme objectif, activez l’option avant l’envoi. Vous pouvez mettre l’objectif en pause, le reprendre ou l’effacer.
- Sélectionnez un passage de la réponse pour poser une question à son sujet, ou ouvrez une conversation latérale avec la commande `/btw`. Les questions de suivi ont leur propre historique et leurs propres brouillons. Vous pouvez insérer un extrait de réponse dans le brouillon principal : le texte déjà saisi est conservé, et c’est vous qui décidez de l’envoyer.
- Après une réponse, vous pouvez accepter une suggestion pour le message suivant. Après une coupure réseau, l’action « Reprendre » permet de poursuivre la requête sans renvoyer le même texte.
- Suivez l’avancement dans le fil, y compris les commentaires intermédiaires. Le plan, les tâches, le contexte et les artefacts s’affichent à la demande et n’occupent pas en permanence de place à côté de l’éditeur.

### Fichiers, vérifications et GitHub

- Depuis le récapitulatif du résultat, accédez aux modifications de la copie de travail. La vue d’ensemble affiche la branche, la base de comparaison, la liste des fichiers et les lignes ajoutées ou supprimées. Un commentaire sur une ligne reste lié au fichier source et au diff.
- Le récapitulatif des vérifications, à côté de la réponse, affiche les commandes et leurs résultats. Il permet de distinguer les vérifications réellement effectuées de celles que l’agent a seulement proposé de lancer.
- Les liens vers les pull requests sont regroupés **par session**. Vous pouvez consulter la PR de l’autre tâche directement depuis la navigation. Les liens en double ne sont affichés qu’une fois ; quand les métadonnées sont disponibles, vous pouvez voir si la PR est ouverte, fermée ou déjà fusionnée.
- Pour un fichier local, vous pouvez accéder à la source ou utiliser les actions du Finder. Le volet latéral permet d’ouvrir un fichier, un terminal ou un navigateur ; les liens vers des fichiers hébergés dans GitHub Releases permettent de les télécharger.

### Instructions, mémoire et migration depuis d’autres outils

- L’éditeur de projet permet d’ouvrir un fichier `AGENTS.md` existant, d’utiliser `CLAUDE.md` comme solution de remplacement prise en charge ou de créer des règles. Si le fichier est modifié en dehors de l’éditeur, celui-ci signale le conflit.
- Les notes de mémoire peuvent être personnelles ou propres au projet. Vous pouvez désactiver leur transmission au modèle. Une suggestion issue d’une conversation peut être modifiée, acceptée ou refusée ; la suggestion seule n’enregistre rien.
- L’assistant de migration accepte les historiques de Claude Code, Codex, Kimi Code CLI, OpenCode, Gemini CLI, Cursor et Antigravity, ainsi que le format JSON portable pris en charge. La mémoire et les instructions se sélectionnent séparément dans l’aperçu. [Comment fonctionne la migration →](docs/guide.fr.md#import)

**Assistant de migration des conversations.** Deux conversations ont été sélectionnées pour le projet « Atlas » : l’une vient de Claude Code, l’autre de Codex. La conversation provenant de Cursor ne sera pas importée.

![Assistant de migration des conversations : dossier de destination, trois sources et deux conversations cochées](docs/images/chat-import.png)

**Mémoire du projet.** L’aperçu pour « Atlas » affiche une note générale et deux notes propres au projet. La mention « Incluse dans la requête » indique quelles notes seront transmises au modèle.

![Paramètres de la mémoire, avec le projet « Atlas » sélectionné et la portée de chaque note](docs/images/project-memory.png)

### Outils de développement et simulateur iOS

- Le client s’appuie sur les fonctionnalités d’OpenCode : fournisseurs de modèles, agents, outils, autorisations, extensions et serveurs MCP. La disponibilité de chaque intégration dépend des paramètres du service.
- Le volet expérimental iOS Simulator affiche l’appareil à côté de la conversation : choix de l’appareil et de la version d’iOS, affichage de l’écran en direct, appuis et balayages. Il nécessite macOS, Xcode et un environnement d’exécution du simulateur. Le contrôle par l’agent s’active séparément pour l’appareil sélectionné et nécessite une intégration configurée.
- Les fonctionnalités de Codeberth sont accessibles via une interface en russe ou en anglais, avec des commandes au clavier et des dispositions adaptées aux fenêtres étroites.

**Le simulateur à côté de la conversation.** À gauche, une discussion sur la vérification des gestes dans le projet « Atlas » ; à droite, un iPhone 17 en cours de simulation avec une application de test. Le bouton « Donner la main à l’agent » est visible au-dessus de l’écran de l’appareil.

![Codeberth avec le thème « Rose poudré » : discussion sur la vérification des interactions tactiles et écran du simulateur iPhone 17 sous iOS 27.2 dans le volet voisin](docs/images/ios-simulator.png)

<a name="gallery"></a>

## Galerie

Les captures ont été réalisées dans le projet fictif « Atlas », avec le thème standard de Codeberth « Rose poudré ». La session principale porte sur la recherche dans le catalogue ; celle d’à côté, sur les routes. La première capture du README montre les deux éditeurs ; plus haut dans la page, on voit une question de suivi dans un volet latéral doté de son propre champ de saisie.

**PR de l’autre tâche.** La fiche de la PR de la session « Routes du catalogue » est ouverte, tandis que le brouillon de la question sur la recherche reste dans la session en cours.

![Consultation de la pull request d’une autre conversation depuis la liste des sessions](docs/images/pull-requests.png)

**Session principale.** La réponse de l’agent, le résultat du travail et la question suivante à l’état de brouillon.

![Conversation « Recherche dans le catalogue » avec un plan de modifications et un message non envoyé](docs/images/session.png)

**Revue de la copie de travail.** La réponse reste à gauche ; à droite figurent la branche, la base de comparaison et le fichier modifié.

![Volet des modifications Git pour src/catalog/search.ts à côté de la discussion sur la tâche](docs/images/review.png)

## Technologies

| Partie | Implémentation |
|---|---|
| Application de bureau | Electron, electron-vite, electron-builder |
| Interface | TypeScript, SolidJS, Vite, composants partagés d’OpenCode |
| Service et outils | Bun, Effect, CLI OpenCode avec les modifications de Codeberth |
| Données locales | SQLite, Drizzle ORM ; paramètres de l’interface dans le profil de l’application |
| Vérifications | Bun Test, Playwright, scénarios isolés sous Chromium et Electron |
| Distribution | Image DMG pour Apple Silicon ; les versions de Codeberth sont publiées sur GitHub Releases |

[En savoir plus sur les couches de l’application et les vérifications →](docs/architecture.fr.md)

## Origine et licence

L’auteur du fork est [Maksim Ziryanov (ACAII)](https://github.com/therealacaii). La base d’origine est OpenCode `v2.5.0` ; les correctifs ultérieurs sont intégrés séparément. Projet d’origine et contributeurs : [anomalyco/opencode](https://github.com/anomalyco/opencode). [Licence MIT](LICENSE).
