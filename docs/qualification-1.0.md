# Masame 1.0 · Qualification avant diffusion

[Prise en main](guide.fr.md) · [Nouveautés](release-notes/v1.0.0.md#français) · [Confidentialité](../PRIVACY.md) · [Bibliothèque](library-deletion.md) · [Distribution mobile](mobile-release.md)

La version du paquet est 1.0.0. La branche de travail ne déclenche aucune publication. Les contrôles automatiques distinguent compilation, simulation de parcours et exécution native. Consigner le commit, le matériel, la version du système, la langue, le moteur graphique, le modèle KataGo et le résultat de chaque essai.

## Reproduire les contrôles

Après [préparation des outils et du moteur](build.md#français), depuis la racine du projet, exécuter les commandes suivantes.

```sh
pnpm install --frozen-lockfile
pnpm exec tsc --noEmit
pnpm exec vitest run
pnpm exec vite build
cargo test --locked --manifest-path src-tauri/Cargo.toml --lib
cargo test --locked --manifest-path tests/library-native/Cargo.toml
cargo test --locked --manifest-path scripts/engine-tests/Cargo.toml --lib
node scripts/third-party-licenses.mjs
```

Les suites Rust recouvrent certains modules communs. Les essais qui nécessitent un véritable binaire KataGo, des réseaux ou une connexion sont marqués séparément. Le test `download_humanv0` contacte le serveur officiel et télécharge environ 99 Mo. Employer un répertoire temporaire vide dans `BADUK_MODELS_DIR`. Pour `engine_end_to_end`, renseigner `BADUK_KATAGO`, `BADUK_KATAGO_CONFIG` et `BADUK_KATAGO_MODEL` avec des chemins absolus.

Dans un environnement Python isolé, installer Playwright et ses navigateurs comme dans [le contrôle des parcours](../.github/workflows/workspaces.yml). Lancer `pnpm exec vite --host 127.0.0.1 --port 45281 --strictPort`, puis dans un autre terminal, utiliser les commandes ci-dessous.

```sh
url=http://127.0.0.1:45281
python tests/workspaces_ui.py "$url"
python tests/workspaces_ui.py "$url" --webkit
python tests/workspaces_ui.py "$url" --3d
python tests/interface_ui.py "$url"
python tests/interface_ui.py "$url" --webkit
python tests/interface_ui.py "$url" --3d
python tests/interface_ui.py "$url" --webkit --3d
python tests/updates_ui.py "$url"
python tests/updates_ui.py "$url" --webkit
python tests/ogs_safety_ui.py "$url"
python tests/ogs_safety_ui.py "$url" --webkit
python tests/performance_ui.py "$url"
python tests/performance_ui.py "$url" --webkit
python tests/performance_ui.py "$url" --3d
python tests/joseki_ritual_ui.py "$url"
python tests/first_lesson_ui.py "$url"
python tests/study_ui.py "$url"
```

Les tests Web utilisent des profils temporaires et des réponses simulées. Les parcours Chromium avec `--3d` demandent SwiftShader. WebKit utilise le rendu disponible sur la machine. Ils vérifient les interactions et les compteurs. Leur cadence ne mesure pas la fluidité d’une application native. En développement, ajouter `?pseudo=1` à l’adresse pour étirer les chaînes du dictionnaire et vérifier les glyphes.

### Position du panneau

Dans la loupe, saisir « panneau » ou « left panel ». Le choix actuel doit prendre le focus. Utiliser les flèches puis Échap. Réglages reste en place pendant le choix. Vérifier le retour au goban, les légendes, les coordonnées et le côté d’ouverture de l’Atelier. Refaire le trajet après rotation de la caméra et vérifier la capture en D5 sur la position témoin. H réduit le panneau du même côté. Q puis Échap doit restituer la partie. Un profil sans préférence conserve le panneau à droite.

Sur un écran large, les commandes se rapprochent du goban quand il reste de l’espace autour de lui. Vérifier les deux côtés, une fenêtre réduite à 820 × 606 à 150 %, le zoom du système et un déplacement physique de la fenêtre entre deux moniteurs de densités différentes. Les dimensions émulées par les tests de parcours ne suffisent pas à valider ce dernier point.

À 150 %, tester le pointage sur le cadran solaire et sur les repères du bilan. Un clic à mi-course dans le ciel doit donner midi à quelques minutes près. Les deux repères de la partie de test doivent conduire respectivement aux coups 12 et 35. Vérifier dans les deux dispositions sur les moteurs disponibles. Les [anciennes mesures de rectangles dans WebKit](https://bugs.webkit.org/show_bug.cgi?id=77998) peuvent utiliser une autre unité que les coordonnées de la souris. Pour comparer des éléments à des échelles différentes dans Playwright, utiliser les boîtes du navigateur exprimées en pixels de fenêtre.

### Lancement hors ligne

Après `pnpm build`, lancer `python tests/bundle_ui.py` dans l’environnement Playwright. Le test sert les fichiers de production sur l’interface de bouclage et refuse les requêtes externes. Il doit passer avec Chromium et WebKit.

- Sur un profil sans session OGS, le premier goban ne charge ni la bibliothèque de communication OGS ni la recherche rapide. Ouvrir l’Atelier par la loupe doit charger la recherche seule.
- Sur un profil de démonstration avec jeu de données OGS anonymisé, une seule connexion simulée doit se former. Reprendre la partie doit présenter les 116 coups de ce relevé et bloquer l’assistance du moteur.
- Mesurer séparément le poids de tous les scripts initiaux, le moment où le goban est dimensionné et le démarrage à froid du binaire installé. La taille du fichier principal seul ne permet pas de conclure sur la fluidité. Vérifier indépendamment la reconnexion avec des comptes de test sur les systèmes visés.

### Changement de vue et endurance

Le parcours Chromium `interface_ui.py --3d` vérifie aussi la libération de l’ancien moteur WebGL après un aller-retour par la 2D. Il garde une référence faible, puis demande au navigateur de libérer les objets inutilisés. Après un changement de Three.js, refaire l’essai avec le rendu matériel et vérifier les reflets et les ombres du goban.

Pour une session manuelle de quatre heures, utiliser le même serveur de développement local et choisir un nouveau fichier de résultats. Une répétition courte est possible avec `--seconds 60 --cycles 6`. L’option `--software` force SwiftShader sur la machine d’essai.

```sh
python tests/endurance_ui.py "$url" endurance.jsonl
```

Le scénario alterne six décors en 3D, le mode sans interface, les deux coups de la position témoin, le retour à la source et le journal de pratique sur un profil temporaire. Il contrôle la position après chaque retour et laisse le goban au repos en 2D ou 3D fixe. Six cycles de chauffe précèdent 48 cycles mesurés. Comparer les échantillons `rest` et `after-rest` de chaque cycle pour compter les images supplémentaires. Comparer `baseline` et `end` après récupération mémoire dans le même mode. Le fichier indique le moteur de rendu, les temps CPU cumulés des processus présents, le tas JavaScript et, quand disponible, la mémoire résidente des processus du navigateur. Cette dernière peut inclure des pages partagées. Elle ne mesure pas la mémoire vidéo. KataGo et l’application native demandent des essais distincts.

## Seize contrôles fonctionnels

| Lot | Essai et condition de réussite | Preuve à conserver |
| --- | --- | --- |
| 1 · Profil | Exporter, vérifier, remplacer, revenir au profil précédent. Refuser les fichiers altérés, trop récents ou trop volumineux avant le remplacement. Tester arrêt forcé et quota insuffisant sur profil jetable. | Nombre de parties, analyses et exercices, SGF, séquence et variante après chaque reprise. |
| 2 · Écriture | Jouer et quitter immédiatement, refaire avec une mise à jour. Réparer un index absent. Refuser deux écritures concurrentes depuis deux processus. | Dernier coup, pendule, branche, aucun doublon, alerte si l’écriture échoue. |
| 3 · Équité | Sur une partie OGS active, essayer l’analyse par menu, clavier, copie SGF marquée, cache, file d’attente et redémarrage. | Aucune nouvelle lecture autorisée, aucun résultat tardif présenté. |
| 4 · Reconnexion | Couper avant et après l’envoi, avec passe et handicap libre, puis reprendre en direct et en correspondance. Parcourir plusieurs pages d’historique. | Un seul coup, pendules serveur et import unique sans rétablir une suppression. |
| 5 · Correction | Charger un ko, une ancienne carte sans historique, un groupe ambigu et un yose. | En cas de doute, aucune note, aucune entrée de journal, aucun changement de répétition espacée. |
| 6 · Installation | Interrompre et reprendre un téléchargement, altérer une copie locale du réseau, vérifier puis réparer. Relancer hors connexion. | Taille et empreinte attendues avant activation, moteur fonctionnel après remise en état. |
| 7 · Compatibilité | Tester installation neuve et mise à jour sur Mac ARM et Intel, Windows x64, Linux AppImage, deb et rpm. Reprendre sur iPhone et Android. | Ouverture par le système, sauvegarde, double toucher mobile, mode avion, mise en veille et reprise. |
| 8 · Mesures | Relever à froid et à chaud, au repos, en mouvement, puis avec KataGo. Faire tourner quatre heures et alterner les scènes. | Temps de démarrage, p95, fréquence, CPU, GPU, mémoire résidente et énergie sur machine modeste et puissante. |
| 9 · Activités | Passer de Jouer à Étudier, Analyser, S’entraîner puis revenir. Ouvrir ensuite une autre partie. | Source intacte, position attendue, aucun ancien panneau affiché sur la nouvelle partie. |
| 10 · Confort | Tester Tab, flèches, Entrée, Échap, zoom, contraste, mouvements réduits, écrans Retina et changement d’écran. | Même intersection en 2D et 3D. Lecture du point et de sa couleur avec VoiceOver, NVDA et Orca. |
| 11 · Comparaison | Utiliser le SGF ci-dessous puis inverser les choix et essayer un cas incertain. | Même historique et règles, captures et libertés vérifiables, perspective du joueur au trait, abstention si nécessaire. |
| 12 · Initiation | Sans moteur ni connexion, parcourir les six gestes, une mauvaise réponse au comptage, sa correction et la séquence guidée. | Capture finale réelle. Relecture par un pédagogue et essai avec des débutants en français et en anglais. |
| 13 · Étude | Ouvrir une collection SGF, changer de branche, annoter, annuler, rétablir, exporter via Partager et recharger. | Note sur le bon nœud, propriétés inconnues et autres parties conservées. |
| 14 · Atelier | Activer Q au clavier, double-cliquer pour revenir, régler séparément les volumes et alterner les qualités. | Aucun coup accidentel, aucune surimpression, contacts lisibles et retour en une action. |
| 15 · Rituel | Tester les trois durées et le rituel complet, avec et sans historique. Franchir le lundi local. | Objectif facultatif, une autre position éligible si disponible, aucune révision forcée en avance. |
| 16 · Langues | Tester FR et EN, accents, caractères asiatiques et textes étirés dans une petite fenêtre. | Aucune action inaccessible, terminologie relue et registre des ressources vérifié. |

### Vérifier les interactions sur ordinateur

- Refaire les essais en fenêtre 900 × 640 avec une échelle de 150 %, puis sur un écran large et entre deux écrans de densités différentes. Parcourir le panneau avec Tab et Maj+Tab. Échap rend le focus au bouton de départ. Vérifier les onglets fixes de Réglages et Apprendre, les commandes de relecture et l’accès aux mises à jour.
- Dans Jouer, contrôler les trois grilles et leurs points étoilés. Dans Mes parties, combiner le signet, la recherche et les filtres. Simuler une erreur d’écriture du favori. L’index revient à l’état précédent sans réécriture du SGF. Vérifier que le retour à la liste ne relit pas les parties à chaque recherche.
- Depuis une partie avec des variantes imbriquées, explorer l’arbre au clavier, revenir à la ligne principale et saisir un numéro de coup en présence de nœuds de commentaire ou de placement. La barre d’historique parcourt tous les nœuds. Le numéro de coup compte les passes et ignore les nœuds sans coup.
- Choisir Caméra libre, glisser avec le bouton droit pendant le jeu, puis avec le bouton gauche dans l’Atelier. Contrôler V, R, Q, le plan large et les touches de cadrage. Enregistrer, renommer, remplacer puis rappeler une vue après un passage en 2D et un redémarrage. Vérifier la restauration d’un profil avec et sans ateliers enregistrés, le refus des doublons et l’absence de changements dans la partie.
- Dans Premiers gestes, essayer une diagonale et sélectionner deux fois la même liberté. Afficher un indice ne doit ni jouer ni valider l’exercice. Après la sortie d’atari, compter une liberté puis trois en alternant **Avant le coup** et **Après le coup**. Après le ko, vérifier B8 et C8 puis revenir à la prise noire. La reprise interdite ne doit jamais figurer dans la partie. Revoir un geste déjà acquis et vérifier la reprise au prochain geste après relance.
- Sur téléphone et tablette, vérifier que les commandes propres à l’ordinateur restent absentes et que la lecture des parties, la confirmation tactile et les sauvegardes restent disponibles. Les essais de navigateur simulés ne remplacent pas ces vérifications physiques.
- Avec la position témoin ci-dessous, explorer A, annoter le coup 7 et revenir à Jouer. Rouvrir Analyser et choisir **Départ · 6**. D4 est à nouveau blanche et D5 est vide. Dans Étudier, avancer d’un coup doit retrouver la prise et la note, y compris après redémarrage. Refaire le retour depuis une autre branche de même longueur et depuis une décision ouverte en revue.
- Dans Apprendre → Progrès, contrôler le journal avec des séances de part et d’autre du lundi local et du Nouvel An. Les flèches parcourent les semaines enregistrées. Activer une pierre doit limiter le détail à sa journée. Toute la semaine rend le focus au jour choisi. Les rituels sont comptés en jours distincts et restent en dehors des essais. Vérifier que la consultation ne modifie ni la répétition espacée ni le journal. Sans historique, la page ne montre pas de calendrier vide.

- Sur un profil neuf, ouvrir Progrès puis Choisir un exercice. Le focus revient sur la première activité visible. Une file vide n’affiche aucune coche et n’attribue aucune journée de rituel à elle seule. Vérifier les liens vers les réseaux et la bibliothèque depuis un exercice vide. Fermer le panneau avec Échap et retrouver le bouton d’origine.
- Dans un mois sans partie, faire deux essais de lecture le même jour. Le journal distingue les deux essais et la lettre indique un jour de pratique. Vérifier l’image exportée et le passage à un mois vide. Les résultats futurs et les activités inconnues ne comptent pas.

### Rechercher un outil ou un coup

- Sur ordinateur, ouvrir la loupe à la souris puis avec ⌘K sur Mac ou Ctrl+K ailleurs. Les raccourcis du goban doivent rester inactifs pendant la frappe. Échap ferme la recherche et rend le focus à la commande initiale. Aucune ouverture depuis la saisie d’un commentaire, une autre fenêtre de dialogue ou un téléphone.
- Chercher « contemplation », « caméra libre », « mise a jour » et « notes ». Une destination indisponible ne doit pas pouvoir être activée. La destination de mise à jour ouvre les réglages sans lancer de recherche ni d’installation.
- Ouvrir un SGF avec passes, commentaires, retraits de pierres et variantes. Chercher un numéro, puis une intersection jouée plusieurs fois. Les flèches changent le diagramme sans déplacer le curseur de la partie. Entrée doit atteindre le bon nœud. Les commentaires ne comptent pas comme des coups, les passes comptent. La numérotation saute la colonne I.
- Refaire avec « prises », « passes » et « notes », y compris dans un brouillon d’étude. Une suppression de pierre par AE ne doit pas devenir une capture. Sur une partie OGS protégée, aucun aperçu de position, accès à l’étude ou appel à KataGo par la recherche.

### Comparer sans perdre le brouillon

- Dans Étudier, annoter une position 13 × 13 avec un triangle et une note. Charger une autre partie en 9 × 9. Depuis son bilan, comparer deux coups avant un tournant puis parcourir la ligne, revenir au départ et ouvrir les deux gobans. Le brouillon 13 × 13 doit rester inchangé.
- Au départ, si une suggestion légale différente existe, vérifier les deux coordonnées proposées. A reprend le coup joué et B la suggestion. Aucune analyse ne doit partir avant le choix. Vérifier qu’un déplacement dans la frise masque le raccourci, puis que Départ le retrouve. Échap revient à la courbe ou à la leçon, avec le focus sur Comparer, sans refaire le bilan.
- Explorer A. Le grand goban montre la nouvelle position et la miniature identifie celle du brouillon. Annuler le remplacement puis exporter le brouillon. Vérifier la taille 13 × 13, le triangle et la note dans le SGF exporté. Reprendre le brouillon puis revenir à la partie 9 × 9. Vérifier également en fenêtre de 900 × 640 à 150 %.
- Sur un profil de test, accepter explicitement le remplacement et relancer. Seule la nouvelle étude doit désormais être proposée. Le fichier exporté reste indépendant.

### Écriture du brouillon et espace disponible

- Dans un profil jetable, bloquer l’écriture de `masame.studyDraft` après avoir annoté une position. Saisir une nouvelle note. Dans une fenêtre de 820 × 606 avec un zoom de lecture réglé sur 150 %, vérifier que le champ actif, l’avertissement, **Réessayer** et **Exporter le SGF** restent visibles. L’export doit conserver la dernière note. Il ne confirme pas l’écriture du brouillon. Rétablir l’accès, réessayer au clavier et vérifier la reprise au même endroit.
- Recommencer avec un brouillon en 13 × 13. Demander son remplacement par une étude en 9 × 9 pendant le refus d’écriture. Après l’échec, vérifier la miniature et la note du 13 × 13. Une nouvelle tentative d’écriture, l’export du profil ou un redémarrage ne doivent jamais appliquer ce remplacement. Si une modification du 13 × 13 était en attente, elle doit pouvoir aboutir.
- Reprendre une étude chargée en commentaires et variantes. Vérifier les deux chemins, le coup de départ, les notes et les propriétés inconnues après navigation, modification, annulation et reprise. À partir de 131 072 caractères communs aux extrémités des deux SGF, le brouillon local peut utiliser une représentation compacte. L’archive de profil conserve les deux arbres complets au format antérieur. Tester un aller-retour sur le même profil et sur un profil distinct. Des changements éloignés ou un stockage déjà rempli peuvent encore dépasser le quota.

### Comparer avant de restaurer

- Sur ordinateur, préparer deux profils de test avec deux parties chacun. Conserver un seul identifiant de partie commun, changer les analyses et ajouter un atelier et un brouillon au premier.
- Rechercher « restaurer » avec la loupe. Le volet est ouvert et le clavier arrive sur son titre. Avant le choix d’une source, aucune prévisualisation ni restauration ne doit démarrer.
- Ouvrir un fichier, la copie du jour et le profil précédent. Vérifier la source et la date, les deux colonnes, les comptes et l’avertissement concernant une partie absente, même à nombre de parties égal. La comparaison porte sur les identifiants locaux des SGF. Elle ne garantit pas que le contenu de deux versions du même SGF soit identique.
- À 150 % en petite fenêtre, vérifier la lecture du tableau, du texte et des actions. Annuler reçoit le focus initial. Entrée ou Échap à cet instant doit fermer uniquement la confirmation et rendre le focus au bouton de la source, sans modifier le profil. Tab et Maj+Tab restent dans le dialogue.
- Jouer en local et passer une fois. Dans le volet, l’export de profil reste permis, la restauration attend l’enregistrement SGF. Annuler, simuler une erreur d’écriture puis réussir. Le même coup doit apparaître dans le fichier et sur le goban. Le focus revient à Ouvrir une sauvegarde et aucune restauration ne démarre. L’action SGF du volet reste absente sur mobile et pendant une partie en ligne, une analyse ou une partie chronométrée.
- Confirmer uniquement sur des données d’essai. Vérifier les nouveaux contenus à la réouverture et le retour avec **Profil précédent**. Sur mobile, vérifier le maintien du dialogue de confirmation natif. Une archive invalide ne doit jamais atteindre l’étape de confirmation.

### Mettre à jour depuis les Réglages

- Sur un profil isolé, vérifier la version installée puis la version proposée. Couper la recherche quotidienne et relancer. Une recherche à la demande doit rester possible. Une recherche, même positive, ne déclenche aucun téléchargement du paquet.
- Lancer le téléchargement signé. Avec et sans taille connue, vérifier l’annonce du transfert, le volume reçu et, uniquement si la taille est connue, la progression en pourcentage. À 100 %, l’application attend encore le signal de vérification du moteur de mise à jour.
- Interrompre le débit côté serveur et annuler au clavier puis à la souris. Le dialogue ne doit disparaître qu’après confirmation du résultat. Vérifier le retour du focus sur « Installer et redémarrer », le maintien de l’ancienne version, des parties et du processus KataGo. Réessayer sans nouvelle recherche.
- Pendant la vérification de la signature ou l’installation, Échap ne ferme ni le dialogue ni les réglages. Les raccourcis et le dépôt d’un SGF ne doivent pas lancer de partie pendant la mise à jour. Contrôler les deux thèmes, la fenêtre minimale, le zoom à 150 % et la réduction des mouvements.
- Simuler une signature invalide, une coupure et, sous Linux, un refus d’autorisation. Aucune redirection automatique vers GitHub. Le lien manuel est réservé aux formats indisponibles ou aux échecs d’installation et ne s’affiche pas après une annulation.
- Essayer la mise à jour complète, vérifier le numéro après redémarrage, la conservation des données et une analyse réelle. Le banc Windows utilise deux installateurs NSIS isolés et un serveur local. Il doit conserver les captures du téléchargement et de l’annulation ainsi que les résultats de la remise en route. Vérifier séparément chaque format Linux installé et les versions de distribution signées avant diffusion.

Sur les profils jetables des essais Windows et AppImage, préparer une étude 9 × 9 avec deux branches, une marque et une lettre. Sur la seconde branche, modifier la note dans l’éditeur avant la mise à jour. Après celle-ci, rouvrir Étudier et vérifier l’aperçu, la pierre blanche en F7, le coup 6, les accents de la note, la présence de la première variante et l’intégrité du brouillon après consultation.

#### Vérification Linux sur une demande d’intégration

Le contrôle Ubuntu 22.04 construit deux versions de test dans les trois formats après les vérifications des paquets ordinaires. Une clé temporaire signe la seconde AppImage. L’application s’exécute dans un répertoire personnel vierge, sur un affichage Xvfb isolé. Seules ces deux compilations utilisent le serveur local éphémère. Elles sont exclues de toute diffusion.

Le scénario ouvre les réglages par l’interface anglaise, attend une progression mesurée, annule pendant un transfert suspendu puis vérifie le retour du focus. La tentative suivante doit remplacer le fichier, le laisser exécutable et redémarrer la seconde version. Cette dernière ne confirme la réussite qu’après relecture du marqueur de profil, du réglage des mises à jour automatiques et du brouillon annoté. Le rapport contient la capture du transfert.

Après les simulations, [le test des paquets](../scripts/test_package_upgrade.py) installe puis remplace les deux versions dans deux répertoires temporaires distincts. [dpkg](https://manpages.debian.org/bookworm/dpkg/dpkg.1.en.html) et [rpm](https://manpages.debian.org/bookworm/rpm/rpm.8.en.html) utilisent chacun leur base locale et une copie scellée du paquet, dans un [espace de noms utilisateur](https://man7.org/linux/man-pages/man1/unshare.1.html). L’essai vérifie la version installée, le changement de l’exécutable et le marqueur du format. Il n’installe rien dans le système de la machine hôte.

Ces racines vides ne valident pas les dépendances d’une distribution. Le démarrage sur Debian et Fedora, le dialogue graphique d’autorisation et les permissions des dossiers restent à tester en session réelle. L’AppImage utilise le mode d’extraction sur la machine de test. Refaire le parcours avec le montage FUSE.

### Régler la lumière en 3D

- Dans **Atelier → Ambiance**, garder le décor Atelier et faire glisser le ciel sans lâcher. L’image et l’heure doivent suivre le pointeur. Relâcher pour retenir le choix, ou presser Échap pendant le geste pour fermer sans le conserver. La partie et sa pendule restent indépendantes de ce réglage.
- Avec le focus sur le ciel, contrôler les flèches (une minute), Page précédente et Page suivante (une heure), Début et Fin (00:00 et 23:59). Retrouver la dernière heure avec **Heure** après avoir essayé les trois éclairages fixes. **Auto** suit l’heure locale. Les saisons illustrées utilisent une latitude conventionnelle de 45° et ne demandent aucune position géographique.
- Inverser Nord et Sud, enregistrer l’atelier, relancer puis le rappeler. Un ancien atelier sans hémisphère conserve le comportement Nord. Lanterne impose son éclairage et cache le ciel. Le décor automatique se décide à l’ouverture, au début de la partie, à l’ouverture d’un classique ou au changement explicite d’hémisphère.
- Dans une pièce immobile, sans variation de lumière perceptible, surveiller séparément les images et l’activité de fond. Comparer trois minutes de nuit dans Atelier en 3D fixe avec la révision précédente. Le mode automatique réévalue la lumière au plus tard après cinq minutes et à la reprise de visibilité. Les scènes animées, les mouvements, le moteur et les entrées du joueur sont des sources d’activité distinctes.

### Repères d’étude

- Ouvrir un SGF contenant `TR[df]LB[de:A][ed:B]AR[df:de]` en 9 × 9. Vérifier le triangle en D4, les lettres A et B en D5 et E6, le sens de la flèche, puis rechercher « repères » dans la loupe. Les aperçus et la lecture d’un fichier local doivent montrer les symboles de la position.
- Dans **Étudier → Repères**, annoter une pierre, un point vide et une position finale. Essayer la souris, le tactile et le clavier, avec et sans moteur, en 2D et en 3D. Vérifier l’absence de coup, de capture, de son de pose et d’analyse. Un clic sur un symbole déjà choisi le retire. Avec la gomme, vérifier aussi les traits et flèches qui touchent le point.
- Commencer une flèche. Échap annule le premier point. Vérifier qu’aucun point de départ ne survit à un changement de position. L’œil masque le dessin sans toucher au SGF. Faire tourner la caméra et exporter une carte postale. Les lettres doivent rester lisibles.
- Exporter l’étude, annuler, rétablir, redémarrer et comparer le brouillon à l’original. Vérifier les positions sœurs, les rectangles compressés, les commentaires seuls, les propriétés inconnues et la suite de la collection. Les propriétés [SGF FF4](https://www.red-bean.com/sgf/properties.html#AR) sont lues uniquement sur leur nœud. Au-delà de deux liaisons par intersection en moyenne, les liaisons supplémentaires restent dans le fichier sans être tracées. Les libellés longs sont abrégés sur le goban.
- Les parties OGS en cours et les copies protégées ne donnent accès ni au brouillon ni à l’aperçu des positions. Les symboles de l’étude ne se superposent pas au comparateur, aux leçons, à la carte du moteur ou au mode sans interface.

### Feuilleter un SGF et suivre ses notes

- Dans **Mes parties**, conserver un fichier dont la racine porte `GN[Étude du kō]`. Chercher « etude du ko » puis combiner avec le filtre Favoris. À défaut de titre, utiliser le nom de l’événement `EV`. Le nom du fichier et les commentaires privés ne servent pas de titre. Une copie conservée auparavant sans titre dans l’index le découvre à son ouverture ou à l’affichage de son aperçu. Il reste en mémoire pour cette session et rejoint l’index lors d’une prochaine modification de la fiche. Aucun balayage des anciens fichiers au lancement ou pendant la recherche.
- Survoler l’œil ne doit déclencher aucune lecture. Ouvrir un aperçu doit lire une seule copie locale. Essayer une lecture lente suivie d’une autre sélection, une copie illisible, un SGF de placement sans coup, un commentaire, une passe et une prise. Échap referme l’aperçu et replace le focus sur l’œil, puis ferme la feuille. La consultation ne remplace pas le goban principal et ne modifie ni partie, ni progression, ni horloge.
- Vérifier au clavier la frise de la ligne principale. **Ouvrir ici** rejoint la position choisie, y compris ses éventuelles annotations et pierres de placement. **Reprendre la partie** conserve la reprise d’une partie locale en cours. Ne pas proposer l’aperçu pendant une partie protégée ou pour une partie OGS identifiée comme active ou sans résultat certain. Refuser aussi une copie marquée dans le SGF, même si un résultat a été édité à la main.
- Avec deux notes au même numéro de coup, les flèches des notes avancent d’un nœud annoté à l’autre. Vérifier la racine, le nom `N`, le commentaire `C`, les notes longues et une bifurcation. Changer de branche doit actualiser le compteur. Refaire l’essai à 900 × 640 avec une échelle de 150 %. Dans une vue tactile mobile, conserver la liste, la recherche par adversaire et la relecture existantes.

### Relire l’avance et revenir au coup

- Revoir sur ordinateur un SGF avec une note sans coup, une passe et un placement de pierres en cours de ligne. Se déplacer dans la courbe, au clavier puis en glissant. Le repère et le goban doivent suivre le même nœud. Une note ne crée aucun numéro de coup. La courbe s’arrête avant le placement que la revue ne peut pas analyser. La suite reste accessible et signale l’absence d’estimation.
- Vérifier le changement de signe de l’avance de Noir, en points et komi compris. Les deux extrémités de l’échelle ont la même valeur absolue. Les raccourcis de phase utilisent le plus grand écart absolu entre positions consécutives évaluées, sans classer ce coup selon le sens de variation. Les limites 50 et 150 coups en 19 × 19 sont ajustées à la surface du goban. Ne pas transformer la deuxième passe, une estimation absente ou une simple fluctuation arrondie à zéro en raccourci.
- Choisir une phase puis **Comparer**. Les coups A et B partent de la position juste avant le coup affiché. Échap retrouve le coup dans la partie. Dans **Moments clés**, vérifier les intersections et les pertes de la lecture approfondie. Leur calcul diffère de celui de la courbe. Ouvrir une leçon puis revenir au bilan. Déplier **Précision** et vérifier le passage au coup suivant d’une catégorie.
- Rouvrir avec une revue locale compatible, sans nouvelle analyse pour tracer la courbe. Vérifier l’ancienne vue sur téléphone et l’absence de bilan pour un SGF en ligne protégé. Contrôler en 2D et 3D, en français et en anglais, à 900 × 640 avec agrandissement maximal.

### Distinguer le goban affiché du fichier complet

Ouvrir une collection SGF de deux parties avec des noms, une variante, un commentaire et un repère. Reculer de deux coups. Dans **Partager**, vérifier la taille, la position et le trait. Annuler le premier enregistrement. Aucun message de réussite ne doit apparaître. Enregistrer ensuite **Position seule (SGF)** et la rouvrir dans un profil d’essai. Vérifier chaque intersection et le trait. Le diagramme contient un seul nœud de placement, sans historique, sans prisonniers, sans variante et sans métadonnées personnelles. Les règles libres inconnues sont omises.

Depuis une partie sur 13 × 13, ouvrir **Compter** et choisir un exemple sur 9 × 9. Dans la feuille de partage sur ordinateur, la vignette et la carte postale doivent suivre le 9 × 9. L’enregistrement du document complet avec ⌘S ou Ctrl+S conserve le 13 × 13 et les autres parties de la collection. Refaire l’essai en 2D et en 3D. Vérifier que le kifu et le SGF désignent le même brouillon lorsqu’un choix de reprise est en attente.

Sur une partie OGS en cours, une copie marquée et une copie d’origine incertaine, vérifier l’absence de l’option **Position seule**. La copie SGF complète garde sa provenance. Vérifier l’accès au partage hors ligne et l’absence de requête au moteur lors de l’export.

### Vérifier le comptage guidé

Sur ordinateur, ouvrir un SGF 9 × 9 avec règles chinoises et komi 7,5. Les livres de joseki et de fuseki ainsi que leurs leçons doivent indiquer 19 × 19, komi 6,5 et règles japonaises. En revenant à la partie, retrouver le SGF intact et sa légende.

Ouvrir **Apprendre → Compter** avec une bibliothèque vide, hors connexion, sans réseau KataGo. Compter une zone en la sélectionnant ou au clavier avec **Compter une zone**. Revenir sur la même zone ne double pas ses points. Toutes les pierres de ces trois diagrammes originaux sont vivantes. Le décompte suit les règles japonaises.

| Position | Noir | Blanc | Résultat |
| --- | --- | --- | --- |
| Les points neutres | 24 | 24 | Égalité. Les 9 points du centre sont neutres. |
| Les prisonniers | 24 + 5 | 27 + 1 | Noir gagne d’un point. |
| Le komi | 28 | 24 + 1 + 6,5 | Blanc gagne de 3,5 points. |

Avec une partie revue, les positions personnelles restent prioritaires. Sélectionner une couleur, essayer un exemple puis revenir. Le choix doit rester actif. Seule la validation d’une vraie estimation personnelle doit modifier les statistiques de comptage, le journal et la fiche de la partie.

Sur téléphone, vérifier dans les deux langues, avec des marges système, que **Compter** précède les activités qui exigent des parties revues. Tester une fenêtre de 320 × 568, puis un appareil plus grand. La zone de défilement des feuilles doit s’arrêter au-dessus de la navigation, y compris dans Réglages et Mes parties. Les quatre onglets restent accessibles. Tester aussi l’ouverture du clavier dans la recherche de la bibliothèque.

Depuis une partie locale en cours, toucher une zone vide, un point neutre puis une pierre. L’indice doit apparaître sous le goban sans déplacer les intersections. Les trois réponses et le retour doivent rester accessibles. Après la troisième position, vérifier le total puis retrouver la partie en cours, sans ajout au journal. Refaire le parcours sur les WebViews d’iOS et d’Android, après installation et après mise à jour avec conservation du profil.

### Suivre une pierre dans Étudier

- Sur la position témoin ci-dessous, sélectionner D4 dans Étudier. Le tableau montre les coups où le groupe ou ses libertés ont changé. Aux coups 2, 3 et 5, vérifier respectivement trois, deux et une libertés. Le coup 6 ne change rien pour D4. Choisir la première colonne puis revenir au départ de l’étude.
- Jouer D5. La prise au coup 7 apparaît avec une croix. Sélectionner **Avant la prise**, puis jouer E6 et D5. Deux losanges désignent les pierres liées, trois points indiquent D6, C5 et E5. Alterner les variantes. Les colonnes suivent uniquement la ligne affichée.
- Refaire le parcours dans les deux langues avec clic, toucher, flèches et Entrée. Tester une position après deux passes, une prise suivie d’une reprise sur la même intersection et un retrait par placement SGF. Le suivi s’arrête à la disparition de la pierre d’origine. Une autre pierre peut être sélectionnée séparément.
- Une sélection seule ne crée aucun brouillon, coup ou appel au moteur. Vérifier que les repères du SGF restent intacts à l’export. La carte postale doit garder les indications affichées. Échap, Repères, une annulation qui reconstruit l’arbre ou le départ d’Étudier arrêtent le suivi. Une copie protégée d’une partie OGS en cours ne permet jamais de l’activer.

### Feuilleter deux variantes déjà présentes dans le SGF

Depuis Étudier, ouvrir l’œil du nombre de variantes sur cette étude originale. Le bouton reste absent dans une ligne sans bifurcation.

```sgf
(;FF[4]GM[1]SZ[9];B[cf];W[df];B[dg];W[gg];B[ef];W[fc](;B[de])(;B[ed];W[de]TR[df]))
```

- Au départ commun, D5 et E6 portent le numéro de leur branche. La première étape montre trois intersections différentes, dont D4 capturée à gauche. La seconde garde la prise au coup 7 à gauche et affiche le coup 8 à droite, avec deux pierres, trois libertés et le triangle sur D4.
- Désactiver Différences et revenir au départ commun avec ←. La commande est alors indisponible. Repartir avec → doit fonctionner sans clic, en conservant le choix précédent. Échap rend le focus à l’œil. Le goban, l’arbre, le brouillon et les notes doivent être inchangés.
- Ouvrir la seconde variante à l’étape 2, la retrouver au bon coup et revenir à la partie. Refaire depuis la position de départ. Dans ce cas le coup 6 doit rester affiché, avec la deuxième variante sélectionnée pour la suite.
- Avec trois branches ou plus, changer une seule colonne avec les chevrons de son numéro. Un commentaire ou un placement avance d’une étape sans changer le numéro de coup. Une passe compte. Deux branches au même premier coup peuvent porter des commentaires différents. À la prochaine bifurcation, ouvrir la position pour en découvrir les suites. Maj avec ← ou → parcourt dix étapes au maximum. La touche Début revient au départ commun.
- Vérifier en 2D et depuis la 3D, à 150 % et en contraste renforcé. Les diagrammes doivent garder la même échelle pendant la lecture, y compris quand une note apparaît. Sur une copie OGS protégée, Étudier reste indisponible. Aucun appel à KataGo dans le lecteur.

#### Choisir par numéro, coup, titre ou commentaire

Ouvrir [Le carrefour de D4](examples/carrefour-d4.sgf) ou [Crossroads at D4](examples/crossroads-d4.sgf). Dans Étudier, cliquer sur la loupe entre les flèches sous l’arbre. L’aperçu ne doit pas modifier la partie ou le brouillon.

- Chercher `E6`. Deux variantes commencent au même point. Leurs titres et leurs réponses diffèrent. Chercher `G7`. Seule la deuxième ligne reste affichée au coup 8. Un point mentionné dans un commentaire ou un placement de pierres ne compte pas comme un coup. `Passe` ou `Pass` doit retrouver la septième variante.
- Saisir `gauche d’abord`, puis `#5`. Vérifier le premier coup en C5. Les chevrons sous le diagramme doivent permettre de parcourir la suite. Dans le champ vide, ← et → font de même. Avec du texte, ces flèches déplacent le curseur. Entrée ouvre la position affichée. Échap revient au bouton sans modifier la sélection.
- Depuis l’œil, choisir la variante 4 à gauche puis la 5 à droite. Le numéro de l’autre goban est indisponible. Comparer les étapes 1, 2, 3 et 4. Les écarts attendus sont 2, 2, 0 et 0 intersections. Au coup 9, les pierres, le trait et les prises coïncident, même si les derniers coups sont différents. Ouvrir une note puis le sélecteur. Échap doit revenir à la note sans déplacer les pierres.
- Avec une longue étude, vérifier la recherche au-delà de la quatrième position et l’accès à la variante 101 avec `101`. L’aperçu affiche au plus quatre coups autour du résultat. Les touches ↑, ↓, Page précédente et Page suivante parcourent les résultats. Une recherche s’arrête avant de choisir une branche de la bifurcation suivante. Confirmer que le fichier exporté reste intact, qu’aucun calcul moteur ne démarre et que le focus reste dans le dialogue actif.

#### Lire le commentaire entier

Ouvrir [Une dernière liberté](examples/derniere-liberte.sgf) ou [One last liberty](examples/last-liberty.sgf). Dans Étudier, choisir « 3 variantes ». Les deux lignes commencent par le même coup en E6. Elles conservent des titres et des commentaires distincts.

- Cliquer sur le livre sous le premier goban. La page apparaît à droite. Lire la question, puis avancer avec →. La pierre blanche en D5 rejoint D4. Le diagramme montre trois libertés en D6, C5 et E5. La note conserve ses paragraphes. Le goban garde sa place et son échelle.
- Revenir aux deux gobans avec Échap. Le focus doit retrouver le livre de la première variante. Ouvrir le second commentaire au clavier. Le texte apparaît à gauche. Avancer pour lire la prise en D5. Vérifier le retour en haut du commentaire et le défilement au clavier. La touche Début dans le texte défile vers le haut.
- Appuyer sur Échap. Quatre intersections diffèrent à l’étape 3. Vérifier la troisième ligne, plus courte, face à la première. Si la ligne de la note est terminée, ← retrouve sa position précédente en un geste. Revenir à l’arbre et vérifier la note du brouillon. Aucune lecture ne modifie le SGF ou ne demande le moteur.

### Position témoin

Dans une copie de test, ouvrir ce SGF puis comparer **D5** et **E6** pour Noir.

```sgf
(;FF[4]GM[1]SZ[9]RU[Japanese]KM[6.5];B[cf];W[df];B[dg];W[gg];B[ef];W[fc])
```

Dès l’ouverture du SGF, le panneau de jeu reste consacré à la partie, même si aucun adversaire IA n’est installé. Sur ordinateur, vérifier dans **Mes parties** que la simple ouverture ne crée aucune entrée. Cliquer sur **Garder ce SGF**, ajouter un signet, relancer l’application et vérifier les favoris. Réouvrir le fichier inchangé et le garder à nouveau doit retrouver la même entrée. Refaire l’essai sur un SGF avec variantes et commentaires. Sur une copie OGS en cours, l’action est absente.

Sans modèle, ouvrir **Voir côte à côte**. Les trois différences sont D5, E6 et D4. En D4, la position A est vide et la pierre blanche de la position B possède une liberté, en D5. Le retour au départ doit donner zéro différence. Aucun score ni aucune réponse adverse ne doit apparaître. Avec un réseau, ouvrir la comparaison pendant le calcul, attendre les deux lectures, contrôler les réponses disponibles et changer un seul des deux coups.

Activer **Suivre D4** ou sélectionner D4 sur l’un des deux gobans, même celui de gauche où la pierre a disparu. **Départ** montre le groupe blanc en atari des deux côtés. **Coup proposé** montre la prise en A et la dernière liberté de Blanc en B. Tester la souris, le toucher, les flèches et Entrée. Le premier Échap quitte le suivi, le second referme les deux gobans. La taille des deux grilles doit rester identique.

Les losanges suivent les pierres reliées par les lignes, les points marquent les libertés distinctes. La variation entre parenthèses se calcule depuis la position de départ. Une reprise sur la même intersection après capture ne ressuscite pas le groupe initial. L’application ne conclut ni à la vie ni à la mort d’un groupe d’après le nombre de libertés. Aucun appel à KataGo pour ce suivi.

D5 capture immédiatement une pierre et E6 n’en capture aucune. Les deux pierres jouées ont quatre libertés. Le score, la préférence et la réponse proposée dépendent du réseau et de la recherche. Les deux lectures visent 100 puis 400 visites par branche, avec des plafonds de 3 et 10 secondes. La préférence exige les deux budgets atteints, un ordre inchangé, au moins un point d’écart final et une variation de l’écart inférieure ou égale à la moitié de celui-ci. Cette règle prudente ne donne aucune certitude statistique. La carte d’influence seule ne prouve ni la vie ni le seki.

Dans **Vérifier la lecture**, l’avance est signée du point de vue du joueur au trait dans la position de départ. L’écart B − A utilise les valeurs approfondies avant tout arrondi. Les cellules sont affichées au centième pour faciliter la vérification et le résumé au dixième. La précision de l’affichage ne mesure pas la fiabilité de la lecture.

### Limites et décision de diffusion

- Les archives version 1 sont en clair et contrôlées par SHA-256. Cette empreinte permet de détecter une altération accidentelle. Accepter uniquement des archives de confiance. Limites de 128 Mio par archive et 16 Mio pour les valeurs du stockage Web. La capacité réelle dépend aussi de la WebView. Conserver à part le profil antérieur avant tout essai de retour à une ancienne version.
- Une restauration remplace le profil après confirmation. Il existe une copie précédente et une copie locale actualisée au lancement au plus une fois par 24 heures. Aucun service de synchronisation. Tester l’échange entre appareils et la compatibilité avec des copies anonymisées issues des versions 0.5 à 0.9 en plus des données synthétiques.
- Un seul brouillon d’étude local. L’annulation en mémoire conserve au maximum trente états, avec réduction pour les gros fichiers. Le SGF exporté conserve l’arbre de l’étude. Un aperçu de réponse n’est ajouté à l’arbre que si le joueur le joue.
- L’identification d’une partie en cours dépend des métadonnées et du contexte connu. Un SGF externe dépouillé de toute provenance ne peut être rapproché de façon fiable d’une partie active. La reconnexion doit être qualifiée sur un environnement OGS autorisé.
- Sur un écran à 60 Hz et une machine adaptée, viser un intervalle de 16,7 ms par image en mouvement. Sur matériel plus lent, vérifier l’adaptation et le repli 2D. Mesurer le repos dans une scène fixe distincte d’une ambiance animée. Rechercher une dérive mémoire après échauffement. Conserver les chiffres et les traces par appareil.
- Avant diffusion, contrôler les artefacts signés de mise à jour, le retour à la version précédente sur profil isolé, la notarisation macOS et la décision de signature sous Windows. Une compilation verte ou une signature locale de test ne valide pas ces étapes. Une publication et une fusion demandent chacune l’accord du responsable.

## Registre de provenance

| Ensemble | Source et vérification |
| --- | --- |
| Application et dépendances | [Licence MIT du projet](../LICENSE), [inventaire des composants, moteurs et polices](../THIRD_PARTY_NOTICES.md), [textes distribués](../src-tauri/resources/licenses/README.txt). Régénérer avec [le script de licences](../scripts/third-party-licenses.mjs) et vérifier les fichiers présents dans chaque paquet. |
| Typographie | Cormorant Garamond et Manrope via Fontsource, SIL OFL 1.1. Les polices CJK de secours sont celles du système. |
| Bois, éclairages, sons et matériaux | [Crédits de l’Atelier](../public/assets/board3d/CREDITS.md) avec les sources CC0 et transformations. [Catalogue](stones-and-scenes.md) et [production des vignettes](../scripts/gallery-thumbs.md). |
| Paysages et sons associés | Fiches de [bambous](../public/assets/board3d/bambous/CREDITS.md), [galets](../public/assets/board3d/galets/CREDITS.md), [hanami](../public/assets/board3d/hanami/CREDITS.md), [hanok](../public/assets/board3d/hanok/CREDITS.md), [honinbo](../public/assets/board3d/honinbo/CREDITS.md), [neige](../public/assets/board3d/neige/CREDITS.md), [nuages](../public/assets/board3d/nuages/CREDITS.md), [pavillon](../public/assets/board3d/pavillon/CREDITS.md), [pluie](../public/assets/board3d/pluie/CREDITS.md) et [verre](../public/assets/board3d/verre/CREDITS.md). |
| Main de l’adversaire | [Modèle MakeHuman, composants CC0 et procédé de fabrication](../src-tauri/assets/hand/CREDITS.md). |
| Parties anciennes | [Provenance des 21 parties d’Edo](../public/assets/classics/SOURCES.md). Coups et informations factuelles, sans reprendre les commentaires des sources. Réexaminer la provenance avant tout ajout. |
| Enseignement | [Initiation originale](../src/workspace/firstSteps.ts), [comptages guidés](../src/count/examples.ts) et position témoin ci-dessus. Les deux leçons « Une dernière liberté » et « Le carrefour de D4 », leurs versions anglaises et leurs commentaires sont des créations originales pour Masame. [Générateur local](../scripts/joseki/generate.ts) des arbres de joseki et de fuseki. Les exercices personnels proviennent des parties du joueur. |

## Premier lancement sur ordinateur

Sur un profil vierge, ouvrir **Jouer à deux** puis revenir avec Échap. **Premiers gestes** et le jeu à deux doivent fonctionner sans connexion. Depuis Jouer, choisir un goban de 13 × 13 et une pendule. **Préparer l’IA** doit montrer Équilibré et Humain, environ 193 Mo, sans requête de catalogue ni téléchargement. Revenir au clavier, puis rouvrir le volet. Vérifier les deux choix et le focus.

- Sur un profil de test, interrompre le transfert d’un modèle, laisser finir l’autre et vérifier la reprise proposée. Le volume restant est estimé à partir des fichiers partiels. Le serveur peut choisir de renvoyer un fichier entier. Un fichier final tronqué doit être réparé.
- Conserver un modèle d’analyse différent. Seul Humain doit être proposé si ce modèle d’analyse est actif. Vérifier le modèle puis annuler la confirmation de suppression et contrôler qu’il est toujours présent.
- Éditer une position en 9 × 9, choisir de la jouer contre l’IA et faire le même aller-retour. Les pierres et le trait doivent être conservés sans ajout de handicap. Aucune partie ne commence avant **Commencer**.
- Répéter à 150 % sur une petite fenêtre. Vérifier le retour dans Réglages si le gestionnaire est ouvert depuis **Moteur et profil**. Sur mobile, conserver le sélecteur de modèles propre à la plateforme.

Les essais de parcours de `interface_ui.py` simulent les réponses du moteur, les téléchargements et la confirmation native. La vérification sur fichiers réels reste distincte.
