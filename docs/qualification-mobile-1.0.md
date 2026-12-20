# Masame 1.0 sur iPhone et Android

Version de travail locale, basée sur le tag desktop `v1.0.0`. Le jeu à deux, le cours et les calculs de prises et de libertés fonctionnent sans réseau. Les modèles facultatifs sont téléchargés sur demande. Le calcul reste sur l’appareil.

## Prendre en main le goban

- Toucher **3D** sur la barre du goban. Une fois la 3D active, la même commande s’appelle **Vue**. Le premier lancement reste en 2D, y compris sur les anciens profils qui enregistraient une préférence 3D de bureau.
- En **3D fixe**, un premier appui vise, un second sur le même point confirme. En **Caméra libre**, glisser un doigt pour tourner, deux pour déplacer, pincer ou écarter pour zoomer. Un geste à plusieurs doigts ou interrompu ne doit jamais jouer un coup. **Recentrer** rétablit le cadrage.
- Le panneau **Atelier** garde le goban à l’écran pendant le choix des matières, du décor et de la vue. Enregistrer une composition dans **Mes ateliers**. **Sans interface** masque les commandes quand la partie le permet. Un toucher ou le retour Android en sort sans jouer.
- Dans **Apprendre**, suivre **Premiers gestes**, puis la partie guidée sur 9×9. Les actions restent accessibles en bas de l’écran pendant la lecture. Le rituel propose aussi des séances de 3, 10 ou 25 minutes et un historique de progression.
- **Comparer deux coups** conserve une seule grille à taille lisible. Choisir A puis B, puis alterner la position initiale et les suites. Le retour préserve la partie originale. Les prises et les libertés sont exactes. La suite proposée par KataGo reste une hypothèse.
- **Jouer → IA → Préparer l’IA** propose les modèles adaptés au téléphone. Le catalogue local suffit à afficher le choix. Un téléchargement interrompu peut être repris. Vérifier ou réparer un fichier dans les options. La suppression d’un modèle demande confirmation.

## Limites et garde-fous

La préférence du rendu tactile est locale au téléphone. L’application limite la résolution et les effets, et suspend le dessin quand la grille est masquée. Une perte de contexte WebGL ramène la session en 2D. Les anciennes analyses restent lisibles. Les classifications absentes exigent un nouveau calcul. Les commandes d’étude sont masquées pendant les situations de jeu protégées. Cette adaptation ne déverrouille pas OGS sur mobile.

La comparaison force les deux coups depuis la même position et conserve la perspective du joueur au trait. Les objectifs sont de 100 visites puis 400 **pour chaque coup**. Une analyse sans données suffisantes, un écart final inférieur à un point ou une estimation instable ne donnent aucune préférence. Le détail indique les visites réellement effectuées. Changer de modèle annule l’ancienne lecture.

## Rejouer les contrôles locaux

Utiliser les dépendances du projet, Python avec Playwright, ses navigateurs WebKit et Chromium et le moteur Rust. Les commandes hors ligne supposent un cache préparé. Pour la compilation native, consulter [le guide de construction](build.md). Les réglages de signature et l’identifiant distinct d’une installation d’essai restent hors du dépôt.

```sh
pnpm build
pnpm exec vitest run --maxWorkers=3
cargo test --locked --offline --manifest-path tests/library-native/Cargo.toml
cargo clippy --locked --offline --manifest-path tests/library-native/Cargo.toml --tests -- -D warnings
python3 tests/bundle_ui.py
pnpm exec vite --host 127.0.0.1 --port 14682 --strictPort
```

Dans un autre terminal, avec le même environnement Python, exécuter les deux parcours tactiles.

```sh
python3 tests/mobile_ui.py http://127.0.0.1:14682
python3 tests/mobile_ui.py http://127.0.0.1:14682 --webkit
```

Les tests d’interface emploient des données synthétiques et simulent le pont natif. Les [fichiers de migration](../tests/fixtures/mobile-050/README.md) ont été produits par la 0.5.0. Pour tester une mise à niveau native, utiliser une instance de test dédiée avec la même identité et une signature compatible entre les deux versions. Créer une partie dans la 0.5.0, modifier la langue et le délai de lecture, relancer, installer la 1.0 sans effacer le stockage et vérifier la position, la bibliothèque et les préférences. Une installation parallèle sous un autre identifiant utilise un stockage distinct.

## Avant une diffusion

- Vérifier les installations et les mises à jour signées sur des appareils physiques, dont un Android peu puissant. Couvrir les versions minimales et les versions récentes du système et de WebView.
- Sur iPhone, tester le moteur Metal et le retour après verrouillage. Sur Android, tester la pression mémoire, le bouton Retour et la reprise après interruption. Tester aussi les tailles de texte, VoiceOver et TalkBack.
- Mesurer sur matériel la latence tactile, les temps d’image, le repos, la chauffe, la consommation et une longue session d’analyse. Documenter le réseau et la taille du goban avec chaque mesure.
- Vérifier l’intégrité de la sauvegarde, des modèles et des parties après migration réelle. Les simulations et les tests du paquet web ne valident ni les stores ni la performance d’un téléphone physique.
