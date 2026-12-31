# Masame 1.3 · Guide du joueur

[Masame](../README.fr.md) · [Télécharger](https://github.com/Slymaster/masame/releases/latest) · [English](guide.md)

[Installation](#installation) · [Premiers gestes](#premiers-gestes) · [Étudier](#étudier) · [Analyser](#analyser) · [Entraînement](#entraînement) · [Goban et caméra](#goban-et-caméra) · [OGS](#ogs) · [Sauvegardes](#sauvegardes)

**Au premier lancement**, pose une pierre pour jouer à deux sur le goban 2D. Aucun compte, téléchargement de modèle ou serveur de jeu n’est nécessaire. Sur téléphone, touche deux fois la même intersection pour confirmer ton coup. Sur ordinateur, le panneau se trouve à droite par défaut.

[Découvrir les outils de la 1.3](1.3.fr.md) · [Comparer les six thèmes](gallery.fr.md) · [Observer sur Pandanet ou essayer KGS](1.3.fr.md#jouer-et-observer-en-ligne) · [Téléchargements et empreintes](../README.fr.md#télécharger)

## Installation

Choisis le fichier adapté à ton ordinateur dans les pièces jointes de la [dernière version publiée](https://github.com/Slymaster/masame/releases/latest), sous **Assets**. Vérifie le numéro de version. Les archives du code source, les signatures `.sig` et les paquets de mise à jour `.app.tar.gz` ont d’autres usages.

### macOS

Masame requiert macOS 13 ou une version ultérieure. Dans **À propos de ce Mac**, regarde la ligne **Puce** ou **Processeur**. Choisis le DMG qui se termine par `aarch64.dmg` pour Apple Silicon ou `x64.dmg` pour Intel. Ouvre-le et glisse Masame dans Applications. Les versions officielles utilisent la signature Developer ID et la notarisation Apple.

Sur Apple Silicon, KataGo utilise Metal. Sur Intel, il utilise OpenCL et peut se rabattre sur le processeur. Les retours de joueurs sur Mac Intel restent précieux.

### Windows

Choisis l’installeur x64 qui se termine par `x64-setup.exe`. La version Windows reste en préversion. L’installeur n’a pas encore de signature Authenticode. SmartScreen ou un antivirus peut le signaler. **Garde tes protections actives.** En cas de blocage, suspends l’installation et consulte le [diagnostic Windows](windows/reliability.md). La réussite des essais automatisés n’exclut pas une détection sur ta machine.

L’installeur inclut les versions OpenCL et CPU AVX2 de KataGo. Masame vérifie les paquets de mise à jour avec sa propre signature, distincte de la signature Windows.

### Linux

Les paquets x86_64 nécessitent glibc 2.35 ou plus récent. Choisis le `.deb` pour Debian ou Ubuntu, le `.rpm` pour Fedora ou l’AppImage pour un exécutable autonome. Les versions Linux restent en préversion.

- Rends l’AppImage exécutable et garde-la dans un dossier où tu peux écrire. Selon ta distribution, il faudra peut-être installer `libfuse2` ou utiliser `--appimage-extract-and-run`.
- Si la fenêtre reste vide avec le pilote propriétaire NVIDIA, essaie de lancer Masame avec `WEBKIT_DISABLE_DMABUF_RENDERER=1`.
- Pour le son des pierres, installe les greffons « good » de GStreamer (`gstreamer1.0-plugins-good` sur Debian et Ubuntu).
- KataGo utilise OpenCL ou le processeur. Si WebGL 2 est indisponible, Masame affiche son goban 2D.

### Android et iPhone

Sur Android 7 ou plus récent, choisis l’APK signé pour ARM64. **Masame GitHub** a sa propre bibliothèque. Pour transférer des parties depuis une autre installation, [exporte ton profil](#sauvegardes) et vérifie la sauvegarde avant toute modification. L’[empreinte du certificat](release-notes/v1.3.0.md#downloads) est distincte du SHA-256 du fichier APK.

Sur iPhone, l’IPA ARM64 vise iOS 16.4 ou plus récent. Il est fourni sans signature pour le développement. Il faut le signer et disposer d’un profil de provisionnement compatible. Les téléchargements GitHub sont indépendants des boutiques.

### Mises à jour

Sauvegarde les parties importantes avant de changer de version. Ouvre **Réglages → Général → Mises à jour**. Tu peux désactiver la vérification quotidienne. **Installer et redémarrer** télécharge et vérifie le paquet adapté. Tu peux annuler le transfert ou le relancer après un échec. Seul le lien de téléchargement manuel ouvre GitHub.

**Tu utilises le DEB ou le RPM de la 0.9.0 ?** Installe une première fois le paquet 1.0 du même format à la main. Les mises à jour suivantes passent par le gestionnaire de paquets du système. Il faut une installation standard dans `/usr/bin/masame`, `pkexec` et un agent graphique d’authentification. C’est le système qui demande l’autorisation. Masame ne te demande jamais le mot de passe administrateur.

## Premiers gestes

Ouvre **Apprendre → Premiers gestes**. Pose une pierre noire en D4. Les quatre intersections vides numérotées sont ses libertés. Découvre ensuite la capture, la fuite, le ko et le comptage avant d’essayer une partie guidée sur 9×9. Tu peux revenir aux leçons précédentes sans modifier tes résultats.

Choisis **Apprendre → Première capture**. Tu joues Noir sur un petit goban 5×5. Blanc répond à chaque coup. Pour gagner, ferme la dernière liberté d’une pierre ou d’un groupe adverse. **Voir un indice** marque une intersection et t’explique pourquoi y jouer. **Annuler** te ramène avant ton dernier coup, même après une défaite.

Dans **Apprendre → Aujourd’hui**, ouvre **Partie guidée 9×9**. Pars d’un goban vide et vérifie le score après deux passes. Pour choisir librement chaque coup, lance **Jeu libre · Initiation** depuis **Jouer** ou **Apprendre**. L’adversaire local joue sans modèle, sans pendule et sans classement. Au comptage, touche un groupe pour corriger son statut. Tu peux reprendre le jeu avant de valider.

Le **Coach** peut signaler une menace avant ton coup, te proposer de rejouer après ton essai ou attendre le bilan. Tu peux le désactiver à tout moment. Les changements de niveau proposés d’après tes exercices demandent ton accord.

Après la partie, ouvre **Bilan interactif**. Choisis une couleur et rejoue la séquence qui précède un moment clé. Essaie une défense sur le goban et regarde les libertés du groupe. Le retour à la partie conserve les coups et les variantes d’origine. Un groupe en danger peut être un sacrifice volontaire. L’analyse stratégique reste disponible avec KataGo.

Retrouve les positions à travailler dans **Apprendre → Aujourd’hui**. Tu peux aussi relire les cartes KataGo enregistrées sans changer leurs échéances. Sur téléphone, **Mes parties** combine recherche par titre, favoris, taille et état. La frise permet de rejoindre une phase et, si une estimation existe, de suivre son évolution au doigt.

Dans **Jouer**, sélectionne **Deux joueurs** ou **IA** puis les règles. Le comptage japonais additionne territoire et prisonniers. Les comptages chinois et AGA additionnent territoire et pierres vivantes. **Auto** rétablit le komi proposé. Les réglages s’appliquent à ta prochaine partie locale.

![Les quatre libertés de D4 dans la première leçon interactive.](images/desktop/step-fr.jpg)

Tu peux jouer à deux, ouvrir un SGF ou apprendre les règles hors ligne. Au clavier, Tab donne la main au goban. Déplace-toi avec les flèches et joue avec Entrée ou Espace. Échap quitte le goban. Utilise ⌘K sur Mac ou Ctrl+K sous Windows et Linux pour trouver une commande, une note, une prise ou un coup. Alt+1 à Alt+4 changent d’activité.

## Étudier

Dépose un SGF dans la fenêtre ou ouvre-le avec ⌘O ou Ctrl+O. Dans **Mes parties**, choisis **Garder ce SGF** pour l’ajouter à ta bibliothèque. Filtre par taille, origine, adversaire, titre, favori ou état de la revue. L’œil de la bibliothèque te laisse parcourir la ligne principale. **Ouvrir ici** amène cette position sur le goban.

### Où le groupe a-t-il perdu sa dernière liberté ?

[Imprime les deux exercices avec leurs réponses au verso](examples/Masame-D4-FR.pdf) ou joue les suites sur le goban.

1. Ouvre [Une dernière liberté](examples/derniere-liberte.sgf) dans **Étudier**. Reviens au coup 6 avec le bouton de bifurcation de l’arbre.
2. Clique sur la pierre blanche en D4. Les losanges indiquent les pierres reliées. Les points marquent leurs libertés. Clique sur une colonne pour revoir un changement du groupe.
3. Essaie la variante où Noir capture en D5. Choisis **Avant la prise** et teste un autre coup. Échap efface la sélection sans ajouter de marque au SGF.

![Suivi de D4 au coup 6. Sa dernière liberté est D5.](images/desktop/liberties-fr.jpg)

### Et si Noir changeait l’ordre de ses coups ?

Ouvre [Le carrefour de D4](examples/carrefour-d4.sgf). Clique sur l’œil à côté du nombre de variantes. À partir de trois variantes, le numéro au-dessus de chaque goban donne accès au choix des suites. Essaie la 4 à gauche et la 5 à droite. Quand l’arbre a plus de quatre branches, la loupe sous l’arbre ouvre cette même recherche depuis l’étude.

![Recherche de D5 dans les sept variantes avec un aperçu de la position trouvée.](images/desktop/find-fr.jpg)

Un numéro désigne une variante. Une coordonnée recherche un coup joué à cet endroit. Les mots recherchent les titres et commentaires. L’aperçu montre le premier résultat de chaque ligne jusqu’à la prochaine bifurcation. Entrée valide le choix. Échap l’annule.

Utilise ← et → pour parcourir les deux suites, Maj pour avancer de dix étapes et Début pour retrouver la position commune. Chaque côté s’arrête à sa fin ou à la bifurcation suivante. Le livre sous un diagramme ouvre la note complète à côté de la position. Échap referme la note puis la comparaison. **Ouvrir la variante** reprend sur le goban choisi au coup affiché.

### Annoter et partager

Dans **Repères**, place des symboles et des lettres ou trace des flèches et des lignes. Échap annule un trait ou rend la main au goban. L’œil masque les marques pour un nouvel essai. Exporte le SGF pour garder tes modifications. L’étude conserve **un seul brouillon local**. Exporte-le avant de le remplacer. Si l’écriture échoue, garde la fenêtre ouverte, exporte le SGF, libère de l’espace puis réessaie.

| Dans Partager | Ce que tu conserves |
| --- | --- |
| SGF complet | Noms, notes, variantes, repères et autres parties du fichier |
| Position seule | Pierres, trait, komi et règles reconnues. Le diagramme omet les suites, les noms, les prisonniers et l’historique du ko. Pour reprendre ou compter, garde le SGF complet. |
| Kifu | Ligne choisie, numérotée par groupes de 100 coups, pour impression, PDF via le système ou PNG |
| Carte postale | Image PNG de la position affichée |

## Analyser

Dans **Analyser**, compare deux coups légaux jusqu’au 19×19 sans modèle. Observe les intersections qui changent, les captures et les libertés. Avec un modèle, KataGo ajoute ses visites, des réponses possibles et des estimations du score. Une lecture incertaine peut laisser la question ouverte.

Après une partie, déplace-toi sur la courbe d’avance. Clique sur une phase, du fuseki au yose, pour retrouver son plus grand écart estimé. **Comparer** repart de la position avant le coup. Essaie ton idée avant de voir le choix du moteur. Échap revient au bilan. Pour approfondir, ouvre un moment décisif et joue la suite.

### Modèles KataGo

Masame inclut le moteur. **Jouer contre l’IA** indique les modèles manquants et leur taille, environ 193 Mo pour les deux modèles d’une première installation. Pour l’analyse, un modèle suffit. Pour un adversaire qui s’inspire du jeu humain de 20 kyu à 9 dan, ajoute le modèle humain. Son niveau reste une estimation qui peut différer d’un classement en ligne.

La liste recommandée fonctionne hors ligne. **Réglages → Moteur et profil → Réseaux** permet de consulter le catalogue à la demande et de vérifier ou réparer un modèle. Masame télécharge les réseaux depuis `media.katagotraining.org` et vérifie leur SHA-256. Ils ont leur propre [licence](https://katagotraining.org/network_license/). Après installation, le jeu et l’analyse fonctionnent en local.

### Face à l’ordinateur

Choisis un niveau, prends de deux à neuf pierres de handicap ou essaie un des six styles historiques de 1850 à 2023. KataGo simule ces styles. Le **Mentor** te laisse rejouer un coup coûteux sans incidence sur ton classement. Si tu autorises le bot à abandonner, **Continuer pour s’entraîner** ouvre une partie distincte sans pendule pour jouer le yose et compter. Le résultat initial reste dans ta bibliothèque.

Hors jeu en ligne, maintiens A pour voir les coups proposés. **Ombre et lumière** affiche sur le bois le contrôle des intersections estimé par KataGo. Tu peux corriger les propositions de pierres mortes au comptage. Dans **Mes parties**, retrouve les revues, les verdicts, la précision et le jeu de mémoire. [Supprimer une partie locale](library-deletion.md) conserve les exercices déjà créés.

## Entraînement

Dans **Apprendre → Aujourd’hui**, choisis 3, 10 ou 25 minutes ou le rituel complet. Tu peux te fixer un objectif hebdomadaire. La revue de tes parties fournit des exercices à partir de tes erreurs et des situations de vie et de mort. Une lecture incertaine ne compte pas comme un échec. Dans **Progression**, choisis un jour du journal ou parcours les semaines précédentes. La lettre mensuelle inclut tes entraînements même si tu n’as joué aucune partie complète.

**Compter** propose trois positions sur 9×9 pour comprendre les points neutres, les prisonniers et le komi. Sélectionne une zone vide pour la compter. Dès que tu as des parties analysées, leurs positions sont proposées en priorité. Seules tes estimations sur tes propres positions alimentent les statistiques.

Dans les ateliers de joseki et de fuseki, essaie une première leçon ou explore les coups en fonction des points perdus et de leur fréquence à ton niveau. Entraîne-toi dans différentes orientations par répétition espacée. Pour le yose, cherche le plus gros coup. Dans les **Classiques**, devine le prochain coup de l’une des [21 parties de l’époque d’Edo](../public/assets/classics/SOURCES.md). Tu peux aussi retrouver les coups des parties de ta bibliothèque.

## Goban et caméra

En 3D, appuie sur **V** pour la caméra libre. Glisse avec le bouton droit pour tourner, ajoute Maj pour déplacer la vue et utilise la molette ou le pincement pour zoomer. **R** recentre la caméra. **Q** masque l’interface quand la position le permet. Appuie sur Q ou Échap, ou double-clique, pour revenir. En étude avec la caméra fixe, la molette parcourt la variante choisie.

![Choix de l’heure dans l’Atelier avec le cadran du ciel.](images/desktop/light-fr.jpg)

Dans **Atelier → Ambiance**, déplace le soleil ou choisis Auto pour suivre l’heure locale. Choisis l’hémisphère pour les saisons. Aucune position géographique n’est partagée. **Mes ateliers** garde jusqu’à huit configurations nommées avec décor, matériaux, éclairage et caméra. Changer d’atelier conserve la partie.

Place le panneau à gauche ou à droite dans **Réglages → Général → Confort de lecture**. Adapte le zoom, le contraste, les animations et le son. La 2D sollicite moins le processeur graphique.

Explore les [matières et les décors](stones-and-scenes.md), du jade aux pierres d’ardoise et de coquillage, des bambous à la neige ou à la salle du Honinbo. Choisis parmi trois formes de goban et six bois. En caméra libre contre le bot, tu peux désactiver la main de l’adversaire dans l’Atelier. Le bouton des coordonnées et la touche C partagent un réglage commun à la 2D et à la 3D.

## OGS

Sur ordinateur, choisis OGS dans Jouer et connecte-toi dans ton navigateur. Cherche une partie en direct ou par correspondance, défie un joueur, observe une partie ou ouvre un résultat. Les notifications fonctionnent pendant que Masame est ouvert. À la première connexion, Masame recherche les parties terminées au cours des dernières 24 heures.

Masame suspend l’assistance pendant le jeu en ligne et sur les copies identifiées comme actives. Cette protection s’applique aussi pendant l’observation d’une partie OGS en cours. N’analyse jamais une partie en cours avec une copie externe. En cas de coupure, attends de retrouver la position du serveur avant de décider si tu dois rejouer.

## Sauvegardes

**Réglages → Moteur et profil → Profil et sauvegardes** exporte les parties, analyses, exercices, progrès, brouillon et préférences. L’archive `.masame` est **en clair**. Garde-la en lieu sûr. Elle exclut les identifiants et les modèles. La limite actuelle est de 128 Mio.

Lors du premier démarrage de la 1.2 sur un profil 1.1, Masame tente d’en conserver une copie indépendante, **Avant la 1.2**. Si la sauvegarde échoue, exporte ton profil avant de continuer. Pour revenir à la 1.1, conserve ton export 1.1 ou la copie antérieure. La 1.1 refuse les archives contenant les données du coach. Les progrès réalisés après la copie restent propres à la 1.2.

Ouvre une sauvegarde de confiance pour la comparer à ton profil avant de confirmer. Repère les parties absentes de l’archive et enregistre les coups en attente en SGF. Échap annule l’opération. **Profil précédent** permet de revenir en arrière. Garde une copie indépendante hors de l’application.

Masame fonctionne sans télémétrie et sans compte Masame. La bibliothèque est locale. Consulte la [politique de confidentialité](../PRIVACY.md) pour les connexions, OGS, les mises à jour et le stockage, et la [notice sur la suppression](library-deletion.md) pour le retrait d’une partie.

## Pour aller plus loin

[Galerie](gallery.fr.md) · [Compilation](build.md#français) · [Version 0.9](release-notes/v0.9.0.md#français) · [Projet initial](proposition.md) · [Qualification de la version 1.0](qualification-1.0.md)

## Remerciements

- [KataGo](https://github.com/lightvector/KataGo), de David J Wu (« lightvector ») et ses contributeurs : le moteur et ses réseaux de neurones.
- [@sabaki/go-board](https://github.com/SabakiHQ/go-board) et [@sabaki/sgf](https://github.com/SabakiHQ/sgf), de Yichuan Shen : logique du goban et lecture des SGF.
- [goban](https://github.com/online-go/goban), d'Online-Go.com : la connexion et le protocole du client OGS (`goban-engine`, Apache-2.0).
- [FSRS](https://github.com/open-spaced-repetition), d'Open Spaced Repetition : la répétition espacée de l'entraînement aux joseki (MIT).
- [three.js](https://threejs.org/), [Tauri](https://tauri.app/) et [React](https://react.dev/).
- Textures de bois d'[ambientCG](https://ambientcg.com/), éclairage (HDRI) de [Poly Haven](https://polyhaven.com/) par Greg Zaal, Jarod Guest, Sergej Majboroda, Dario Barresi et Andreas Mischok, sons de pierres et d'ambiance de [Freesound](https://freesound.org/) par billhails2, Hongsungbock, MPooman, ellie.vanderlip, Olichite, Nox_Sound, kyles, PhilllChabbb et callmethefoo — tous en CC0.
- La main de l'adversaire, faite avec les ressources CC0 de [MakeHuman](https://static.makehumancommunity.org/) et MPFB : voir [CREDITS.md](../src-tauri/assets/hand/CREDITS.md).
- Polices : Cormorant Garamond et Manrope, sous SIL Open Font License.

## Licence

Masame est publié sous [licence MIT](../LICENSE). Les composants tiers gardent leurs propres licences ; la liste complète est dans [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md).
