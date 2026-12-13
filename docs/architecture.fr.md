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

L’arborescence de travail est un monorepo TypeScript organisé en espaces de travail Bun. La version de référence de Bun est la 1.4.4. Vite compile l’interface SolidJS, electron-vite compile les différentes parties de l’application de bureau et electron-builder produit le paquet macOS et l’image DMG. La CLI est incluse dans la distribution de bureau. L’utilisateur n’a pas à la compiler séparément.

<a name="compare-with-opencode"></a>

## Comment vérifier les différences avec OpenCode

La base est OpenCode `v2.5.0` (`e6b216fd824d02493c7696e0dd012ddead3e6135`) et l’instantané du fork est `1d3c5c7a5883dcb66238f23be636a6bc8253f95a`. L’historique public de Codeberth commence par un commit qui lui est propre ; on compare donc deux arborescences :

```sh
git fetch --no-tags https://github.com/anomalyco/opencode.git refs/tags/v2.5.0
base=$(git rev-parse 'FETCH_HEAD^{commit}')
fork=1d3c5c7a5883dcb66238f23be636a6bc8253f95a # или HEAD для текущего среза
git diff --shortstat "$base" "$fork"
git diff --name-status "$base" "$fork"
git diff "$base" "$fork" -- packages/cli packages/core packages/protocol packages/server
```

| Périmètre | Fichiers | Par où commencer la revue |
|---|---:|---|
| `packages/app` | 149 | Navigation, disposition des sessions, éditeur et paramètres |
| `packages/gui-plugins` | 60 | Conversation latérale, revue Git, simulateur et notifications |
| `packages/desktop` | 44 | Importation, profil de l’application, démarrage du service et empaquetage |
| `packages/core` | 23 | Mémoire, instructions, sessions et fournisseurs |
| `packages/client`, `packages/protocol`, `packages/schema`, `packages/server` | 22 | Contrats HTTP, gestionnaires, schéma des erreurs et client généré |
| `packages/session-ui`, `packages/ui` | 20 | Fil, composants et thème |
| `packages/cli`, `packages/plugin`, `packages/util` | 3 | Assistant du simulateur, contrat des plugins et format de version |
| Hors de `packages/` | 87 | Documentation, images, configuration de la compilation et workflows amont supprimés |

**CLI.** Codeberth est un fork du monorepo OpenCode. Son [script de compilation de la CLI](../packages/cli/script/build.ts) compile le binaire à partir de la même arborescence que l’application. Electron inclut `opencode-cli` et `opencode-cli.version` dans les [ressources de l’application](../packages/desktop/electron-builder.config.ts). Dans cet instantané, `packages/cli/src` est identique à la version amont. La seule différence dans `packages/cli` est le [plugin auxiliaire du simulateur](../packages/cli/script/preview-simulator-agent/index.ts). Le service compilé intègre les modifications du cœur et du serveur ; la distribution n’a donc besoin ni d’un correctif appliqué au binaire compilé ni d’une surcouche autour d’une installation d’OpenCode.

**Tests.** La comparaison fait apparaître 10 ajouts, 42 modifications et 1 suppression parmi les fichiers `*.test.*` / `*.spec.*`. Ces chiffres portent sur les fichiers ; le taux de couverture n’a pas été publié. Exemples : [conversations côte à côte et restauration des brouillons](../packages/app/e2e/regression/new-navigation.spec.ts), [isolation des questions posées dans le panneau latéral](../packages/app/e2e/regression/btw-sidebar.spec.ts), [reprise après une erreur du fournisseur](../packages/app/e2e/regression/timeline-stream.spec.ts), [test du composant séparateur](../packages/app/component-tests/resize-handle.spec.ts), [mémoire du projet](../packages/core/test/personal-memory.test.ts), [importation des conversations](../packages/desktop/src/main/files/chat-import.test.ts) et [vérification des mises à jour](../packages/gui-plugins/src/updater/codeberth.test.ts).

**Linters, vérification des types et CI.** Depuis la racine : `bun install --frozen-lockfile`, puis `bun run check` (qui inclut Oxlint, ast-grep et la vérification des types des paquets via Turbo) et `bun run lint:changed "$base"` pour les fichiers TypeScript de l’interface graphique qui ont été modifiés. Les tests unitaires s’exécutent depuis les répertoires des paquets, par exemple `cd packages/core && bun test test/personal-memory.test.ts`. Aucune GitHub Action n’est configurée dans le dépôt public. Si Husky est installé, le [hook pre-push](../.husky/pre-push) lance le lint sur les fichiers modifiés ainsi que la vérification générale. La compilation de la version et la vérification du lancement de l’application depuis le DMG dans un profil distinct sont effectuées localement. Aucune exécution complète de la suite de tests amont n’a été publiée.

[Retour à la présentation de Codeberth](readme/README.fr.md)
