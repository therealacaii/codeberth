# Comment fonctionne Codeberth

La fenêtre de l’application et l’exécution des tâches sont séparées. L’interface affiche les sessions et envoie les commandes ; le service local conserve l’historique et appelle les modèles et les outils. Deux panneaux ouverts peuvent ainsi conserver des brouillons indépendants tout en utilisant le même service.

| Couche | Responsabilités | Emplacement dans l’arborescence de travail |
|---|---|---|
| Enveloppe de l’application de bureau | Fenêtres Electron, intégration à macOS et au Finder, démarrage du service et connexion à celui-ci, empaquetage de l’application | `packages/desktop` |
| Interface | Projets, navigation, éditeur de messages, disposition de plusieurs sessions, paramètres et localisation | `packages/app` |
| Fil et composants | Messages, résultats des outils, éléments de commande et thème | `packages/session-ui`, `packages/ui` |
| Outils de la fenêtre | Conversation latérale, navigateur, fichiers, terminal, revue Git, contexte, objectif, simulateur et mises à jour | `packages/gui-plugins` |
| Client et API | Schémas, protocole, API HTTP, requêtes du client et événements de mise à jour de l’interface | `packages/schema`, `packages/protocol`, `packages/server`, `packages/client` |
| Exécution | Sessions, modèles, autorisations, MCP, outils, file d’attente des messages et migrations SQLite | `packages/core`, `packages/ai`, `packages/codemode` |
| CLI | Exécutable fourni avec l’application et permettant de démarrer le service | `packages/cli` |

## Du message au résultat

1. L’utilisateur choisit un modèle et envoie un message depuis un panneau précis. Les brouillons des autres panneaux restent en place.
2. Le client transmet la requête au service avec l’identifiant de la session. Le service la place dans la file d’attente et enregistre l’état.
3. Le cœur sélectionne le modèle, les instructions et les outils autorisés pour la tâche. Les notes de mémoire ajoutées manuellement sont prises en compte selon les paramètres.
4. Les événements du service actualisent le fil. Depuis le résultat, on peut accéder à un fichier, aux vérifications ou à la vue d’ensemble de la copie de travail. On peut aussi poser séparément une question sur un passage cité dans la conversation latérale.

## Où sont stockées les données

Les sessions et la mémoire gérée relèvent du service. Les pièces jointes sont associées à des enregistrements dans la base de données et au stockage de fichiers. Les règles du projet sont stockées dans le dépôt lui-même. L’enveloppe de Codeberth dispose de son propre profil d’interface ; lorsqu’il se connecte à un service OpenCode partagé et compatible, l’utilisateur voit l’historique de ce service. Le stockage local de l’historique ne signifie pas que la génération fonctionne en autonomie : le traitement des requêtes dépend du fournisseur du modèle choisi.

## Compilation et vérifications

[Build, test and contribute (EN)](build.md#english) · [Русский](build.md)

L’arborescence de travail est un monorepo TypeScript organisé en espaces de travail Bun. La version de référence de Bun est la 1.4.4. Vite compile l’interface SolidJS, electron-vite compile les différentes parties de l’application de bureau et electron-builder produit le paquet macOS et l’image DMG. La CLI est incluse dans la distribution de bureau. L’utilisateur n’a pas à la compiler séparément.

<a name="compare-with-opencode"></a>

## Comment vérifier les différences avec OpenCode

La base est OpenCode `v2.5.0` (`e6b216fd824d02493c7696e0dd012ddead3e6135`) et l’instantané du fork est `3683d553b8c7b7bc4db2b8238abfe1c35f9e3c9e`. L’historique public de Codeberth commence par un commit qui lui est propre ; on compare donc deux arborescences :

```sh
git fetch --no-tags https://github.com/anomalyco/opencode.git refs/tags/v2.5.0
base=$(git rev-parse 'FETCH_HEAD^{commit}')
fork=3683d553b8c7b7bc4db2b8238abfe1c35f9e3c9e
git diff --shortstat "$base" "$fork"
git diff --name-status "$base" "$fork"
git diff "$base" "$fork" -- packages/cli packages/core packages/protocol packages/server
```

[CLI](../packages/cli/script/build.ts) · [Desktop](../packages/desktop/electron-builder.config.ts) · [Quota GUI](../script/quota-gui-staging/README.md) · [Tests](build.md#tests)

[Retour à la présentation de Codeberth](readme/README.fr.md)
