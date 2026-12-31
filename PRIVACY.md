# Privacy policy · Politique de confidentialité

[English](#english) · [Français](#français) · Masame 1.3 · macOS, Windows, Linux, iPhone, Android

## English

*Updated 31 December 2026*

**You can use Masame without an account or an internet connection.** The app has no Masame login, analytics, advertising, tracking or automatic crash reporting. The developer operates no server for your games. Local play, reading SGFs, searching the library and switching between the nine interface languages all work on your device. The fonts and translations are bundled with the app.

### Connections made by the app

The services below can see your IP address and the requests they receive. Their own privacy policies apply. On desktop, automatic update checks are enabled by default. A previously connected OGS account may also reconnect at launch.

| Service | When Masame connects and what it sends |
| --- | --- |
| KataGo models · all devices | The recommended list is bundled. Requesting the online catalogue contacts `katagotraining.org`. Installing or repairing a model downloads its files from `media.katagotraining.org`. Play and analysis with installed models run locally. These downloads do not upload your positions. |
| GitHub · desktop | At startup, Masame checks for updates at most once per 24 hours via `github.com` and its file servers. You can disable automatic checks in **Settings** or check manually. Downloading an update requires your action. |
| KGS · all devices, experimental | When you submit the sign-in form, Masame sends your KGS username, password and interface locale to `www.gokgs.com` over HTTPS. The app clears the password field and does not save the password. Session cookies are held in memory. KGS receives your matchmaking preferences, estimated rank and game actions, including moves and scoring decisions. Closing the room requests sign-out. |
| Pandanet / IGS · all devices | Selecting **Live games** opens a guest connection to `igs.joyjoy.net` on TCP port 6969. Masame requests public tables and sends the table number you choose to observe. **This connection is unencrypted.** Someone on the network could read or alter the traffic. The room accepts no personal credentials, moves or chat. |
| OGS · desktop | Signing in, following a game, opening an OGS record or checking its status can contact `online-go.com`. OGS receives requests and actions such as challenges, moves and scoring choices. For automatic scoring, Masame can send the OGS board position, board size, player to move, rules, komi and an OGS authorisation token to `ai.online-go.com`. |

A link you choose to open in your browser connects to its destination. SGF origin labels such as Dragon Go Server, FoxWQ and WBaduk are local metadata. Selecting a library filter does not contact those sites.

### OGS sessions and notifications

You sign in through your browser. Masame does not receive your OGS password. It tries to store the session in the system keychain. If access fails, it can store the session in a local JSON file in the app’s data folder and try to move it into the keychain later.

When connected, Masame checks finished-game history to recover missed records, starting with the preceding 24 hours on the first sync. The last point checked for each account stays on the device. While the desktop app is open in the background, local notifications can show turns, challenges and game starts or endings. Masame runs no push service. The phone apps have no OGS client or game notifications.

### Local data, exports and backups

Games, analyses, progress, preferences, study drafts and downloaded models are stored on your device. Performance counters stay in memory. Windows can also keep small local startup logs. Masame does not upload these diagnostics automatically.

Masame refreshes a rolling local profile backup at startup, at most once every 24 hours. Restoring a profile keeps a copy of the previous one. **These backups and exported `.masame` files are unencrypted.** They can include player names, SGFs, comments, reviews, learning history and settings. They exclude online sign-in credentials and downloaded model files.

Choose the destination for exported files carefully. A cloud folder or sharing app may transfer them to another provider. Copies outside Masame can remain after uninstalling it. [Deleting a local game](docs/library-deletion.md) explains what is removed from the library.

Depending on your settings, Apple or Google may back up games and preferences under your account. Masame excludes model downloads from iPhone and Android backups. Android’s backup rules also exclude the OGS session file. App stores process downloads under their own policies and may provide aggregate statistics to the developer.

### Children and contact

Masame’s local features require no personal details from children. Online services can involve other players and are subject to each service’s rules. The [1.3 guide](docs/1.3.md) describes the available connections.

For privacy questions, email [the maintainer](mailto:sylvain@guarani-llc.com). [GitHub issues](https://github.com/Slymaster/masame/issues) are public. Keep private game records, backups, passwords and sign-in links out of reports. You can inspect the [app code](src/) and [native connections](src-tauri/src/). Changes to this policy will appear here with a new date.

## Français

*Mis à jour le 31 décembre 2026*

**Tu peux utiliser Masame sans compte ni connexion à Internet.** L’application ne propose aucun compte Masame et n’intègre ni mesure d’audience, ni publicité, ni pistage, ni envoi automatique de rapports de plantage. Le développeur n’exploite aucun serveur pour tes parties. Le jeu local, la lecture des SGF, les recherches dans la bibliothèque et le choix entre les neuf langues de l’interface fonctionnent sur ton appareil. Les polices et les traductions sont embarquées.

### Connexions établies par l’application

Les services ci-dessous peuvent voir ton adresse IP et les requêtes qu’ils reçoivent. Chacun applique sa propre politique de confidentialité. Sur ordinateur, la recherche automatique de mises à jour est activée par défaut. Un compte OGS déjà utilisé sur l’appareil peut aussi se reconnecter au démarrage.

| Service | Quand Masame se connecte et ce qu’il transmet |
| --- | --- |
| Modèles KataGo · tous les appareils | La liste recommandée est embarquée. Demander le catalogue en ligne contacte `katagotraining.org`. Installer ou réparer un modèle télécharge ses fichiers depuis `media.katagotraining.org`. Le jeu et les analyses avec les modèles installés s’exécutent localement. Tes positions ne sont pas envoyées lors des téléchargements. |
| GitHub · ordinateurs | Au démarrage, Masame vérifie les mises à jour au plus une fois par période de 24 heures via `github.com` et ses serveurs de fichiers. Tu peux désactiver cette recherche dans **Réglages** ou lancer une vérification manuelle. Le téléchargement d’une mise à jour demande une action de ta part. |
| KGS · tous les appareils, expérimental | Lorsque tu valides le formulaire, Masame transmet ton pseudo KGS, ton mot de passe et la langue de l’interface à `www.gokgs.com` en HTTPS. L’application efface le champ du mot de passe et ne l’enregistre pas. Les cookies de session restent en mémoire. KGS reçoit tes préférences de recherche, ton niveau estimé et tes actions de jeu, dont les coups et les choix de comptage. Fermer le salon déclenche une demande de déconnexion. |
| Pandanet / IGS · tous les appareils | Choisir **Parties en direct** ouvre une connexion en invité à `igs.joyjoy.net` sur le port TCP 6969. Masame demande la liste des tables publiques et transmet le numéro de celle que tu choisis d’observer. **La connexion est en clair.** Un tiers sur le réseau pourrait lire ou modifier les échanges. Ce salon ne permet ni de saisir des identifiants personnels, ni de jouer, ni de discuter. |
| OGS · ordinateurs | La connexion, l’observation, l’ouverture d’une partie OGS ou la vérification de son état peuvent contacter `online-go.com`. OGS reçoit tes demandes et actions, notamment les défis, les coups et les choix de comptage. Pour le comptage automatique, Masame peut envoyer à `ai.online-go.com` la position OGS, la taille du goban, le trait, les règles, le komi et un jeton d’autorisation OGS. |

Quand tu ouvres un lien dans ton navigateur, celui-ci contacte le site de destination. Les provenances SGF comme Dragon Go Server, FoxWQ et WBaduk sont des indications locales. Les filtres de la bibliothèque ne contactent pas ces sites.

### Sessions et notifications OGS

Tu te connectes dans ton navigateur. Masame ne reçoit pas ton mot de passe OGS. Il essaie de conserver la session dans le trousseau du système. En cas d’échec, il peut l’enregistrer dans un fichier JSON local du dossier de données de l’application et tenter de la transférer au trousseau plus tard.

Une fois connecté, Masame consulte l’historique des parties terminées pour récupérer celles qui manquent. La première synchronisation commence par les 24 heures précédentes. Le repère de lecture de chaque compte reste sur l’appareil. Quand Masame est ouvert en arrière-plan sur ordinateur, des notifications locales peuvent signaler ton tour, un défi, le début ou la fin d’une partie. Masame n’exploite aucun serveur de notifications. Sur téléphone, il n’y a ni client OGS ni notification de partie.

### Données locales, exports et sauvegardes

L’appareil conserve les parties, analyses, progrès, préférences, brouillons d’étude et modèles téléchargés. Les compteurs de performances restent en mémoire. Sous Windows, de petits journaux de démarrage peuvent aussi être conservés localement. Masame n’envoie pas automatiquement ces diagnostics.

Au démarrage, Masame actualise une copie locale du profil au plus une fois par période de 24 heures. Restaurer un profil conserve une copie du précédent. **Ces sauvegardes et les exports `.masame` sont lisibles en clair.** Ils peuvent contenir des noms de joueurs, des SGF, des commentaires, des analyses, l’historique d’apprentissage et des réglages. Les identifiants de connexion aux serveurs et les fichiers des modèles en sont exclus.

Choisis avec soin la destination des exports. Un dossier synchronisé ou une application de partage peut les transmettre à un autre prestataire. Les copies extérieures à Masame peuvent subsister après sa désinstallation. Le [guide de suppression d’une partie locale](docs/library-deletion.md) détaille les effets sur la bibliothèque.

Selon tes réglages, Apple ou Google peuvent sauvegarder tes parties et tes préférences sous ton compte. Masame exclut les modèles téléchargés des sauvegardes iPhone et Android. Sur Android, les règles de sauvegarde excluent aussi le fichier de session OGS. Les boutiques traitent les téléchargements selon leurs propres politiques et peuvent fournir au développeur des statistiques agrégées.

### Enfants et contact

Les fonctions locales de Masame ne demandent aucune information personnelle aux enfants. Les services en ligne peuvent mettre en présence d’autres joueurs et relèvent des règles de chaque service. Le [guide 1.3](docs/1.3.fr.md) détaille les connexions disponibles.

Pour une question de confidentialité, écris au [responsable du projet](mailto:sylvain@guarani-llc.com). Les [tickets GitHub](https://github.com/Slymaster/masame/issues) sont publics. N’y joins ni partie privée, ni sauvegarde, ni mot de passe, ni lien de connexion. Tu peux consulter le [code de l’application](src/) et les [connexions natives](src-tauri/src/). Toute modification de cette politique paraîtra ici avec une nouvelle date.
