<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="../images/codeberth-wordmark.svg">
    <source media="(prefers-color-scheme: dark)" srcset="../images/codeberth-wordmark-dark.gif">
    <img src="../images/codeberth-wordmark-light.gif" width="254" alt="Codeberth">
  </picture>
</p>

Codeberth est une version indépendante d’OpenCode Desktop. Menez deux tâches avec l’IA, chacune avec son brouillon, et posez une question à part sans interrompre le travail.

Si le quota est épuisé, un modèle compatible peut prendre le relais. Choisissez quand changer, combien de temps attendre et si vous autorisez les cartes de réinitialisation.

**[Télécharger · macOS · Apple Silicon (arm64) · DMG](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.21/Codeberth-2.5.0-21-arm64.dmg)** · [Codeberth 2.5.0 (21)](https://github.com/therealacaii/codeberth/releases/tag/2.5.0-codeberth.21) · [SHA-256](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.21/SHA256SUMS) · **[Installation et premier lancement](#start)**

[Русский](../../README.md) · [English](README.en.md) · Français · [Toutes les langues](README.md)

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/split.gif">
  <img src="../images/split.png" alt="Deux sessions Codeberth indépendantes, avec des destinataires et des brouillons distincts, dans une même fenêtre">
</picture>

[Abonnements et limites](#limits) · [Dossiers de discussions](#folders) · [Fonctionnalités](#features) · [Installation et premier lancement](#start) · [Documentation](#docs)

Une session modifie la recherche, l’autre vérifie les routes : ouvrez-les côte à côte, gardez un brouillon dans chacune et consultez la PR de l’autre tâche sans quitter la session en cours.

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/side-chat.gif">
  <img src="../images/side-chat.png" alt="Une question de suivi sur une recherche vide, à côté de la tâche principale du projet « Atlas »">
</picture>

`/btw` · `+` / `⌘U` · 20 MB — Joignez des fichiers, réessayez après une coupure ou poursuivez dans une discussion distincte. Le brouillon reste dans le volet latéral.

<a name="limits"></a>

## Abonnements et limites

Uniquement en cas de refus lié au quota avant la réponse. Il faut un délai connu pour attendre (15 min maximum par défaut). Cartes Codex et GLM uniquement, une par compte sur 24 h. Utilisation testée en simulation seulement.

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/subscription-strategies.gif">
  <img width="545" src="../images/subscription-strategies.png" alt="Stratégie équilibrée pour tous les projets, réinitialisations désactivées. Les actions indisponibles ou non autorisées sont ignorées.">
</picture>

- **Économique**: Modèle gratuit → Abonnement → Attente → Réinitialisation
- **Équilibrée**: Abonnement → Modèle gratuit → Réinitialisation → Attente
- **Continue**: Réinitialisation → Abonnement → Modèle gratuit → Attente
- **Manuelle**: Modèle gratuit / Abonnement / Attente / Réinitialisation
- **Personnalisée**: ↕ Attente → Abonnement → Modèle gratuit → Réinitialisation

Par défaut : Équilibrée. Les cartes sont désactivées pour chaque stratégie. Vous pouvez choisir ou annuler. Le mode automatique garde une carte en réserve. Le changement transmet le contexte et peut coûter de l’argent. L’estimation API n’est pas une facture.

La stratégie peut être définie pour l’application, le projet, le dossier ou la discussion. Le dossier n’autorise pas les réinitialisations automatiques. Après un changement, la demande suivante repart du modèle principal.

[Quota GUI · English](../subscriptions.en.md#providers) · [Русский](../subscriptions.md#providers)

<a name="quota"></a>

### Quotas et utilisation : exemple

Il reste à Codex 0 % du quota de cinq heures et 58 % du quota hebdomadaire.

<img width="455" src="../images/quota-limits.png" alt="Il reste à Codex 0 % du quota de cinq heures et 58 % du quota hebdomadaire.">

Consommation quotidienne de jetons sur sept jours. La courbe jaune indique le taux de succès du cache.

![Consommation quotidienne de jetons sur sept jours. La courbe jaune indique le taux de succès du cache.](../images/quota-usage.png)

<details>
<summary>Quotas restants chez OpenAI et Anthropic.</summary>

![Quotas restants chez OpenAI et Anthropic.](../images/quota-overview.png)

Consommation par fournisseur et coût estimé au tarif de l’API en jaune.

![Consommation par fournisseur et coût estimé au tarif de l’API en jaune.](../images/quota-models.png)

</details>

Atlas dispose de deux réinitialisations. Fermez la fenêtre sans confirmer pour les conserver.

<img width="510" src="../images/quota-reset.png" alt="Atlas dispose de deux réinitialisations. Fermez la fenêtre sans confirmer pour les conserver.">

<a name="folders"></a>

## Dossiers de discussions

Regroupez les discussions sans déplacer les fichiers ni fusionner les historiques. Partagez au besoin consignes, objectif, notes et références. Le modèle et l’agent concernent les nouvelles discussions. Chacune peut avoir sa stratégie.

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/chat-folders.gif" width="760">
  <img width="295" src="../images/chat-folders.png" alt="Créer le dossier Documentation, y déplacer la discussion sur l’aide à la recherche depuis Interface et choisir la stratégie économique pour le nouveau dossier.">
</picture>

[English](../guide.en.md#folders) · [Русский](../guide.md#folders)

## Codeberth 2.5.0 (21)

Consultez les quotas et leur date de renouvellement si le fournisseur les indique. Chaque conversation a son navigateur. Agrandissez les captures dans la conversation. Interface en 14 langues.

`/btw` · Dossiers de discussions · Abonnements et limites · Quota GUI

Restauration de la fenêtre et révision des textes russes et anglais. [Versions](https://github.com/therealacaii/codeberth/releases)

<a name="start"></a>

## Installation et premier lancement

Sans Developer ID ni notarisation Apple. Un service distant peut demander un compte, une clé et un paiement. GitHub est facultatif. L’historique reste local. Le service distant reçoit la demande et son contexte. Les règles d’accès peuvent imposer une confirmation.

Ouvrez l’image disque et faites glisser Codeberth dans le dossier « Applications ». Éjectez l’image disque, puis lancez l’application depuis « Applications ». Ouvrez le dossier du projet, puis choisissez un fournisseur disponible et un modèle. Vous pouvez démarrer une conversation vide ou importer des conversations existantes.

> Explique le contenu de ce dossier et indique par quel fichier commencer. Ne change rien.

[Installation et premier lancement](../guide.fr.md)

## Ce qui a changé par rapport à OpenCode [v2.5.0](https://github.com/anomalyco/opencode/tree/v2.5.0)

| Dans quelle situation ? | Ce que Codeberth ajoute |
|---|---|
| Deux tâches avancent en parallèle | Des sessions complètes côte à côte. Chacune a son éditeur, son destinataire et ses onglets latéraux ; la largeur des volets et les brouillons sont conservés. |
| Vous voulez approfondir un point d’une réponse, mais votre question principale est déjà rédigée | Une conversation latérale à partir d’un passage sélectionné. Vous pouvez en insérer un seul extrait dans le brouillon principal, sans y recopier tout l’échange. |
| La pull request de l’autre tâche est prête | Une fiche de PR directement sur la ligne de la session : consultez son état et son lien sans changer de conversation active. |
| Vous quittez un autre outil | Un assistant regroupe dans un même projet les conversations sélectionnées dans plusieurs sources. Les règles et les notes sont transférées séparément, avec un aperçu. |
| Plusieurs modèles doivent connaître les règles du projet | Un éditeur de fichier d’instructions et une mémoire configurable, avec des espaces personnel et projet. Vous choisissez ce qui est conservé et transmis aux modèles. |
| Vous testez une application iOS avec un agent | Un volet expérimental affiche l’écran du simulateur en direct à côté de la conversation. Donner la main à l’agent est une action distincte. |

OpenCode prend en charge le choix des modèles, l’exécution des outils, les autorisations et MCP. Le fork reste compatible avec l’historique local partagé ; ses principales modifications concernent l’espace de travail, la migration des données et la gestion du contexte.

L’état de la PR ne dit pas si les contrôles automatiques de GitHub ont réussi.

La mémoire personnelle et celle du projet nécessitent l’option expérimentale `personal_memory` ([English](../guide.en.md#import) · [Русский](../guide.md#перенос-данных))

<a name="docs"></a>

## Documentation

| Ce que vous voulez faire | Où trouver l’information |
|---|---|
| Prendre en main, installer ou mettre à jour l’application | [Installation et premier lancement](../guide.fr.md) |
| Découvrir les outils de l’espace de travail | [Fonctionnalités](#features) · [Galerie](#gallery) |
| Transférer les conversations, les règles et les notes | [Importation et mémoire](../guide.fr.md#import) |
| Comprendre où se trouvent l’historique, les paramètres et les outils | [Architecture, pile technique et structure du projet](../architecture.fr.md) |

[GitHub Issues · Codeberth](https://github.com/therealacaii/codeberth/issues/new/choose) · [Build (EN)](../build.md#english) · [Сборка (RU)](../build.md)

## Pour la revue de code

La CLI est compilée à partir du code source de ce même fork et livrée avec l’application. Le dépôt public ne contient pas de workflows GitHub Actions pour Codeberth ; les linters, la vérification des types et certains tests sont exécutés localement. Le taux de couverture des tests n’est pas publié.

[Vue d’ensemble des modifications, commandes de comparaison et liens vers les tests](../architecture.fr.md#compare-with-opencode)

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
- L’assistant de migration accepte les historiques de Claude Code, Codex, Kimi Code CLI, OpenCode, Gemini CLI, Cursor et Antigravity, ainsi que le format JSON portable pris en charge. La mémoire et les instructions se sélectionnent séparément dans l’aperçu. [Comment fonctionne la migration →](../guide.fr.md#import)

**Assistant de migration des conversations.** Deux conversations ont été sélectionnées pour le projet « Atlas » : l’une vient de Claude Code, l’autre de Codex. La conversation provenant de Cursor ne sera pas importée.

![Assistant de migration des conversations : dossier de destination, trois sources et deux conversations cochées](../images/chat-import.png)

**Mémoire du projet.** L’aperçu pour « Atlas » affiche une note générale et deux notes propres au projet. La mention « Incluse dans la requête » indique quelles notes seront transmises au modèle.

![Paramètres de la mémoire, avec le projet « Atlas » sélectionné et la portée de chaque note](../images/project-memory.png)

### Outils de développement et simulateur iOS

- Le client s’appuie sur les fonctionnalités d’OpenCode : fournisseurs de modèles, agents, outils, autorisations, extensions et serveurs MCP. La disponibilité de chaque intégration dépend des paramètres du service.
- Le volet expérimental iOS Simulator affiche l’appareil à côté de la conversation : choix de l’appareil et de la version d’iOS, affichage de l’écran en direct, appuis et balayages. Il nécessite macOS, Xcode et un environnement d’exécution du simulateur. Le contrôle par l’agent s’active séparément pour l’appareil sélectionné et nécessite une intégration configurée.

**Le simulateur à côté de la conversation.** À gauche, une discussion sur la vérification des gestes dans le projet « Atlas » ; à droite, un iPhone 17 en cours de simulation avec une application de test. Le bouton « Donner la main à l’agent » est visible au-dessus de l’écran de l’appareil.

![Codeberth avec le thème « Rose poudré » : discussion sur la vérification des interactions tactiles et écran du simulateur iPhone 17 sous iOS 27.2 dans le volet voisin](../images/ios-simulator.png)

<a name="gallery"></a>

## Galerie

Les captures ont été réalisées dans le projet fictif « Atlas », avec le thème standard de Codeberth « Rose poudré ». La session principale porte sur la recherche dans le catalogue ; celle d’à côté, sur les routes. La première capture du README montre les deux éditeurs ; plus haut dans la page, on voit une question de suivi dans un volet latéral doté de son propre champ de saisie.

**PR de l’autre tâche.** La fiche de la PR de la session « Routes du catalogue » est ouverte, tandis que le brouillon de la question sur la recherche reste dans la session en cours.

![Consultation de la pull request d’une autre conversation depuis la liste des sessions](../images/pull-requests.png)

**Session principale.** La réponse de l’agent, le résultat du travail et la question suivante à l’état de brouillon.

![Conversation « Recherche dans le catalogue » avec un plan de modifications et un message non envoyé](../images/session.png)

**Revue de la copie de travail.** La réponse reste à gauche ; à droite figurent la branche, la base de comparaison et le fichier modifié.

![Volet des modifications Git pour src/catalog/search.ts à côté de la discussion sur la tâche](../images/review.png)

## Technologies

| Partie | Implémentation |
|---|---|
| Application de bureau | Electron, electron-vite, electron-builder |
| Interface | TypeScript, SolidJS, Vite, composants partagés d’OpenCode |
| Service et outils | Bun, Effect, CLI OpenCode avec les modifications de Codeberth |
| Données locales | SQLite, Drizzle ORM ; paramètres de l’interface dans le profil de l’application |
| Vérifications | Bun Test, Playwright, scénarios isolés sous Chromium et Electron |
| Distribution | Image DMG pour Apple Silicon ; les versions de Codeberth sont publiées sur GitHub Releases |

[En savoir plus sur les couches de l’application et les vérifications →](../architecture.fr.md)

## Origine et licence

L’auteur du fork est [Maksim Ziryanov (ACAII)](https://github.com/therealacaii). La base d’origine est OpenCode ; les correctifs ultérieurs sont intégrés séparément. Projet d’origine et contributeurs : [anomalyco/opencode](https://github.com/anomalyco/opencode). [Licence MIT](../../LICENSE).
