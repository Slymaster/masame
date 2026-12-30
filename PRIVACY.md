# Privacy policy · Politique de confidentialité

*Masame, on macOS, Windows, Linux, iPhone and Android. Effective 1 December 2026.*
*En français plus bas.*

## English

**Masame collects no data.** There is no Masame account, no analytics, no tracking, no advertising and no crash reporting. Masame has no server: nothing you do in the app is sent to its author or to anyone else.[^remote-en]

### What the app connects to, and why

- **katagotraining.org** (and its download server, media.katagotraining.org), the official KataGo site: to read the list of networks and to download the networks you choose. On desktop the recommended list is local. Viewing it sends no request to KataGo. The online catalogue is optional. Phones fetch the catalogue when you open the manager. Once your two models are installed, you can play and review offline. These requests carry nothing about you beyond what any download does (your IP address, seen by that site).
- **Desktop only — GitHub** (github.com and its file servers): at most once a day, Masame asks whether a new version exists (you can turn this off in Settings), and downloads an update only when you click Install and restart.
- **Desktop only — OGS** (online-go.com, and ai.online-go.com, OGS's scorer): only if you sign in to OGS or watch games there. Sign-in happens in your browser; Masame never sees your password and prefers the system keychain for its OGS sign-in. If the keychain refuses access or is unavailable, Masame stores the session in a local JSON file in the app's data directory and attempts to migrate it to the keychain later. Profile exports exclude that session. When connected, Masame checks your finished-game history to catch up on missed games, starting with the last 24 hours on the first sync. Its per-account history cursor stays on this device. What you then share with OGS is governed by OGS's own privacy policy.
- **The phones have no OGS in this version**, so on iPhone and Android the only host Masame contacts is katagotraining.org.[^remote-en]
- <a id="remote-engine"></a>**Optional remote KataGo.** Analysis runs on your device by default. If you enable a remote engine, the server you choose receives the board position, move history and analysis settings for each analysis it runs, including background reviews. At launch and on retries, Masame opens a WebSocket connection and requests `/health` to identify the engine. Those requests carry no positions. `ws://` is unencrypted, so use `wss://` over the internet.
- A link you tap (the source code, a licence) opens in your browser.

[^remote-en]: Except for a [remote engine you set up yourself](#remote-engine).

### What stays on your device

Your games library, your settings, your learning progress (exercises, decks, streak, rank) and the downloaded networks are stored in the app's own folder on your device. Nothing in it is sent anywhere.[^remote-en] SGF files you export go where you choose. Deleting the app deletes them.

### Backups

Masame makes one rolling local profile backup on launch, at most once per 24 hours, and keeps a copy of the previous profile when you restore another. These local files and any `.masame` archives you export are **unencrypted**. They can contain game records, player names, comments, reviews, learning history and preferences. They exclude OGS sign-in data and model files. Keep exports private. Copies saved outside the app remain there when you uninstall. The performance counters stay in memory and are never uploaded.

- **iPhone:** your device's iCloud backup includes your games and settings, as for any app, but never the networks (they are excluded and downloaded again when needed).
- **Android:** Android's Auto Backup includes your games and settings, never the networks, and never an OGS sign-in token.

These backups are made by Apple or Google under your account, not by Masame.

### Notifications

On desktop, Masame can show local system notifications about your OGS games (your move, a challenge, a game that starts or ends), only while it is open in the background. They are created on your computer; there is no push server. The phone versions send no notifications.

### Children

Masame collects nothing from anyone, children included. On the phones there is no chat, no account and no contact with other players.

### The stores

Apple's App Store and Google Play may collect information when you download the app, under their own privacy policies. Masame receives none of it beyond the anonymous, aggregated statistics both consoles show every developer.

### Contact

Questions or concerns: open an issue at [github.com/Slymaster/masame/issues](https://github.com/Slymaster/masame/issues), or write to sylvain@guarani-llc.com. Masame is open source (MIT), so all of the above can be checked in [its code](https://github.com/Slymaster/masame). If this policy changes, the new version will be published here with its date.

## Français

**Masame ne collecte aucune donnée.** Pas de compte Masame, pas de statistiques d'usage, pas de pistage, pas de publicité, pas de rapports de plantage. Masame n'a pas de serveur : rien de ce que tu fais dans l'app n'est envoyé à son auteur ni à personne d'autre.[^remote-fr]

### À quoi l'app se connecte, et pourquoi

- **katagotraining.org** (et son serveur de téléchargement, media.katagotraining.org), le site officiel de KataGo : pour lire la liste des réseaux et télécharger ceux que tu choisis. Sur ordinateur, afficher les modèles recommandés ne contacte pas KataGo. Le catalogue en ligne est facultatif. Sur téléphone, le gestionnaire consulte le catalogue à l’ouverture. Une fois les deux modèles installés, tu peux jouer et analyser hors ligne. Ces requêtes ne disent rien de toi au-delà de ce que dit n'importe quel téléchargement (ton adresse IP, vue par ce site).
- **Sur ordinateur seulement — GitHub** (github.com et ses serveurs de fichiers) : au plus une fois par jour, Masame demande s'il existe une nouvelle version (désactivable dans les Réglages), et ne télécharge une mise à jour que si tu cliques sur Installer et redémarrer.
- **Sur ordinateur seulement — OGS** (online-go.com, et ai.online-go.com, le compteur de points d'OGS) : seulement si tu te connectes à OGS ou si tu y regardes des parties. La connexion se fait dans ton navigateur ; Masame ne voit jamais ton mot de passe et privilégie le trousseau du système pour ta connexion OGS. Si son accès est refusé ou indisponible, Masame conserve la session dans un fichier JSON local du dossier de données et tente de la transférer ultérieurement au trousseau. Cette session est exclue des exports de profil. À la connexion, Masame consulte ton historique de parties terminées pour récupérer celles qui manquent, en commençant par les dernières 24 heures lors de la première synchronisation. Le repère de lecture de chaque compte reste sur cet appareil. Ce que tu partages ensuite avec OGS relève de la politique de confidentialité d'OGS.
- **Les téléphones n'ont pas OGS dans cette version** : sur iPhone et Android, le seul site que Masame contacte est katagotraining.org.[^remote-fr]
- <a id="moteur-distant"></a>**Moteur KataGo distant facultatif.** Par défaut, l'analyse se fait sur ton appareil. Si tu actives un moteur distant, le serveur que tu choisis reçoit la position, l'historique des coups et les paramètres de chaque analyse qu'il effectue, y compris pour les revues en arrière-plan. Au démarrage et à chaque tentative de reconnexion, Masame ouvre une connexion WebSocket et demande `/health` pour identifier le moteur. Ces requêtes ne contiennent aucune position. La connexion `ws://` n'est pas chiffrée, donc utilise `wss://` sur Internet.
- Un lien que tu touches (le code source, une licence) s'ouvre dans ton navigateur.

[^remote-fr]: Sauf pour un [moteur distant que tu configures toi-même](#moteur-distant).

### Ce qui reste sur ton appareil

Ta bibliothèque de parties, tes réglages, ta progression (exercices, decks, série de jours, rang) et les réseaux téléchargés sont rangés dans le dossier de l'app sur ton appareil. Rien n'en sort.[^remote-fr] Les fichiers SGF que tu exportes vont où tu le décides. Supprimer l'app les supprime.

### Sauvegardes

Masame actualise une copie locale du profil au démarrage, au plus une fois par période de 24 heures. Lors d’une restauration, il conserve aussi une copie du profil précédent. Ces fichiers et les exports `.masame` sont **lisibles en clair**. Ils peuvent contenir des parties, des noms de joueurs, des commentaires, des analyses, l’historique d’apprentissage et des réglages. Les données de connexion OGS et les fichiers des réseaux en sont exclus. Garde tes exports en lieu sûr. Les copies enregistrées hors de l’application restent à leur emplacement après la désinstallation. Les compteurs de performances restent en mémoire et ne sont jamais transmis.

- **iPhone :** la sauvegarde iCloud de ton appareil inclut tes parties et tes réglages, comme pour toute app, mais jamais les réseaux (ils en sont exclus et se retéléchargent au besoin).
- **Android :** la sauvegarde automatique d'Android inclut tes parties et tes réglages, jamais les réseaux, et jamais un jeton de connexion OGS.

Ces sauvegardes sont faites par Apple ou Google sous ton compte, pas par Masame.

### Notifications

Sur ordinateur, Masame peut afficher des notifications locales du système sur tes parties OGS (à toi de jouer, un défi, une partie qui commence ou se termine), seulement quand il est ouvert en arrière-plan. Elles sont créées sur ton ordinateur ; il n'y a pas de serveur de notifications. Les versions téléphone n'envoient aucune notification.

### Enfants

Masame ne collecte rien de personne, enfants compris. Sur téléphone, il n'y a ni discussion, ni compte, ni contact avec d'autres joueurs.

### Les stores

L'App Store d'Apple et Google Play peuvent recueillir des informations quand tu télécharges l'app, selon leurs propres politiques. Masame n'en reçoit rien, hormis les statistiques anonymes et agrégées que les deux consoles montrent à tout développeur.

### Contact

Une question, une inquiétude : ouvre une issue sur [github.com/Slymaster/masame/issues](https://github.com/Slymaster/masame/issues), ou écris à sylvain@guarani-llc.com. Masame est open source (MIT) : tout ce qui précède se vérifie dans [son code](https://github.com/Slymaster/masame). Si cette politique change, la nouvelle version sera publiée ici, avec sa date.
