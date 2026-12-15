# Installation et premier lancement

**[Codeberth 2.5.0 (22) · macOS · Apple Silicon](https://github.com/therealacaii/codeberth/releases/tag/2.5.0-codeberth.22)** · [SHA256SUMS](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.22/SHA256SUMS)

<a id="mobile"></a>

Codeberth est compatible avec l’application mobile OpenCode. Sur le Mac, ouvrez les réglages de jumelage de Codeberth et scannez le code QR avec OpenCode sur votre téléphone.

Sans Developer ID ni notarisation Apple. Un service distant peut demander un compte, une clé et un paiement. GitHub est facultatif. L’historique reste local. Le service distant reçoit la demande et son contexte. Les règles d’accès peuvent imposer une confirmation.

1. Dans la version de votre choix, téléchargez le fichier de la forme `Codeberth-2.5.0-22-arm64.dmg`. Les archives *Code source* ne sont pas des programmes d’installation.
2. Ouvrez l’image disque et faites glisser Codeberth dans le dossier « Applications ». Éjectez l’image disque, puis lancez l’application depuis « Applications ».
3. Si macOS bloque le premier lancement, vérifiez la provenance du téléchargement. L’autorisation propre à l’application se trouve dans « Réglages Système → Confidentialité et sécurité ».
4. Ouvrez le dossier du projet, puis choisissez un fournisseur disponible et un modèle. Vous pouvez démarrer une conversation vide ou importer des conversations existantes.

## Configuration du simulateur iOS

Ouvrez le panneau du simulateur à côté de la conversation. Si Xcode n’est pas encore installé, cliquez sur « Installer Xcode depuis l’App Store », puis lancez Xcode et terminez sa configuration. Si seuls les Command Line Tools sont sélectionnés, choisissez l’installation complète de Xcode dans Xcode → Settings → Locations. Dans Codeberth, cliquez sur « Actualiser la liste des appareils », puis sur « Installer les outils du simulateur ». Si nécessaire, téléchargez l’environnement d’exécution iOS depuis le panneau, puis sélectionnez un appareil.

[Google AI Ultra · Quota GUI](subscriptions.en.md#providers) · [Abonnements et limites](readme/README.fr.md#limits)

## Fenêtre de travail

[Dossiers de discussions](readme/README.fr.md#folders) · `/btw` — Joignez des fichiers, réessayez après une coupure ou poursuivez dans une discussion distincte. Le brouillon reste dans le volet latéral.

Sélectionnez un projet dans la navigation et décrivez la tâche. Si votre question porte sur un passage précis d’une réponse, sélectionnez-le pour poser une question dans la conversation latérale. Pour travailler sur une autre tâche en parallèle, choisissez « Ouvrir à côté » dans la session correspondante. Il s’agit d’une conversation distincte, mais les deux tâches peuvent travailler sur les mêmes fichiers : vérifiez la branche et le répertoire avant de modifier quoi que ce soit.

Lorsque l’agent a terminé, ouvrez le récapitulatif des vérifications et cliquez sur « Voir les modifications ». Le diff local porte sur la copie de travail, tandis que la liste des PR repose sur les liens de la session sélectionnée. Ce sont deux sources distinctes : la présence d’une PR ne signifie pas que toutes les modifications locales ont déjà été envoyées sur GitHub.

<a name="import"></a>

## Transfert de données

Dans l’assistant de premier lancement ou via la commande de transfert de la palette de commandes, sélectionnez la source et le projet de destination. L’importation de l’historique prend en charge Claude Code, Codex, Kimi Code CLI, OpenCode, Gemini CLI, Cursor, Antigravity et un format JSON portable. L’assistant lit les formats locaux pris en charge. Si vous relancez l’importation, les conversations reconnues ne sont pas ajoutées une seconde fois.

Le transfert des conversations, des notes de mémoire et des règles du projet se fait séparément. Dans l’aperçu du contexte, cochez les entrées souhaitées ; vous pouvez modifier une note avant de l’enregistrer. L’importation des notes n’active pas à elle seule leur transmission au modèle.

- **Règles du dépôt :** « Paramètres → Projets → projet concerné → Général ». Les modifications sont enregistrées dans le fichier de règles du projet et peuvent être intégrées à Git.
- **Mémoire personnelle et mémoire du projet :** section de personnalisation des paramètres. Vérifiez la portée de chaque entrée et n’activez l’utilisation de la mémoire que pour les notes que vous souhaitez transmettre au modèle.
- **Historique partagé d’OpenCode :** si vous vous connectez au même service local, il n’est pas nécessaire de transférer manuellement ses sessions. L’historique appartient au service, tandis que Codeberth dispose de son propre profil d’interface.

## Mise à jour de l’application

Dans son implémentation locale, Codeberth vérifie ses propres versions publiées sur GitHub au démarrage, puis toutes les 10 minutes si la vérification automatique est activée. Pour lancer une vérification manuelle : **Paramètres → Général → Mises à jour**.

Lorsqu’une version plus récente est publiée avec une image disque compatible, choisissez **« Télécharger la mise à jour »**. Une fois le téléchargement terminé, quittez Codeberth et remplacez l’application dans « Applications ». La première version ne prévoit pas d’installation automatique suivie d’un redémarrage. Mettre à jour la version d’origine d’OpenCode ne met pas non plus à jour Codeberth.app : l’application nécessite une version publiée séparément par le fork.

[Retour à la présentation de Codeberth](readme/README.fr.md)
