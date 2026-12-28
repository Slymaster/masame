# Masame 1.2.0 · Qualification avant diffusion

Cette version de développement prolonge la 1.1.0. Le [guide français](guide.fr.md#premiers-gestes) et le [guide anglais](guide.md#first-steps) décrivent le parcours. La validation d’une plateforme demande au moins une installation native, une reprise et une comparaison du résultat enregistré. Un passage dans un navigateur seul ne couvre pas ces contrôles.

## Parcours de référence sans modèle

1. Sur un profil de test neuf, couper le réseau et laisser les modèles absents. Ouvrir **Apprendre → Aujourd’hui**. Essayer **Premiers gestes**, **Première capture** puis **Partie guidée 9×9**. Aller du plateau vide au comptage. Vérifier qu’un essai erroné, un indice ou la fermeture de la leçon préservent la partie et l’étude ouvertes.
2. Choisir **Jeu libre · Initiation**. Vérifier l’absence de pendule et de classement. Jouer au centre, fermer au tour adverse, rouvrir et constater une seule réponse. Répéter depuis **Mes parties**, puis avec un modèle déjà installé. Vérifier le même adversaire et le même historique.
3. Sur un groupe en atari défendable, essayer les trois niveaux. Le débutant reçoit un avertissement, l’intermédiaire peut revenir sur sa décision et l’avancé joue sans interruption. Désactiver le coach, relancer et vérifier que le choix reste le même. Une proposition de changement ne doit jamais se valider seule.
4. Après deux passes, marquer un groupe mort, annuler le marquage et reprendre le jeu. Revenir au comptage et valider. Comparer le résultat à la réouverture et dans le SGF. Tester aussi abandon et égalité. Vérifier que le rang et le réglage de force restent inchangés.
5. Ouvrir **Bilan interactif**. Sur une partie sans camp connu, choisir Noir ou Blanc. Rejouer les coups qui précèdent une décision, essayer une autre défense puis revenir à la partie. Comparer le SGF, les commentaires, les variantes et le résultat avec l’original. Vérifier en 2D et en 3D. Un bilan sans moment vérifiable conserve la navigation.
6. Revoir une position dans **Aujourd’hui**. Afficher et masquer l’indice, tenter un coup puis réessayer. Seul le premier essai compte, avec la mention de l’aide reçue. Après quatre réussites autonomes sur cinq positions distinctes réparties sur deux séances, tester le refus puis l’acceptation d’une aide plus discrète.
7. Sur téléphone, vérifier l’accès au bilan sans modèle, la navigation par phase, le déplacement du doigt sur une courbe partielle et le retour à la position visée. Tester les favoris, la recherche avec et sans accents, les filtres de taille et d’état et la reprise. Refaire en petit format et avec les marges de sécurité de l’appareil.

## Modèle facultatif et données

- En l’absence de modèle, les faits tactiques décrivent les libertés et la possibilité d’une capture immédiate. Le bilan propose jusqu’à trois décisions. Un sacrifice peut être délibéré. L’adversaire d’initiation emploie des règles locales sur 9×9.
- Avec un modèle, lancer l’analyse depuis le bilan. Changer de partie ou de modèle pendant la lecture. Vérifier qu’aucun résultat tardif ne remplace la nouvelle position. Retirer le modèle sur le profil de test et relire les données compatibles. Les points manquants restent visibles. Relire une carte KataGo enregistrée ne modifie pas son échéance.
- Dans une partie OGS active, observée ou copiée, contrôler l’absence d’assistance, y compris pendant une reconnexion. Utiliser les fixtures de test pour ces vérifications.
- Sur une copie de profil 1.1, vérifier les parties, favoris, analyses, réglages et échéances avant et après import. Vérifier la présence de **Avant la 1.2** dans **Profil et sauvegardes** et l’indépendance de cette copie vis-à-vis de la sauvegarde quotidienne. Conserver aussi un export 1.1 indépendant. Une 1.1 ne lit pas une archive contenant `masame.coach`. La copie antérieure ne contient pas les progrès ultérieurs.
- Tester aussi un profil vide, une sauvegarde trop volumineuse et une interruption de restauration sur des données jetables. Vérifier que les champs du profil précédent ne sont pas mélangés avec ceux de l’import.

## Tests reproductibles

Exécuter à la racine du dépôt avec les dépendances du projet et les deux navigateurs Playwright installés.

```sh
pnpm test
pnpm build
python3 tests/bundle_ui.py
cargo test --locked --manifest-path src-tauri/Cargo.toml --lib
cargo test --locked --manifest-path tests/library-native/Cargo.toml --lib
cargo test --locked --manifest-path scripts/engine-tests/Cargo.toml --lib
pnpm exec vite --host 127.0.0.1 --port 45281 --strictPort
```

Dans un autre terminal, avec le serveur précédent actif, lancer les scénarios ciblés. Le [workflow d’interface](../.github/workflows/workspaces.yml) contient aussi les parcours généraux, les tests 3D et les contrôles de mise à jour.

```sh
set -e
url=http://127.0.0.1:45281
for scenario in guided_nine coach mobile ogs_safety
do
  python3 "tests/${scenario}_ui.py" "$url"
  python3 "tests/${scenario}_ui.py" "$url" --webkit
done
python3 tests/coach_ui.py "$url" --3d
```

Avant diffusion, répéter les parcours sur les distributions Windows, Linux et macOS, puis sur des appareils iOS et Android physiques. Vérifier séparément les signatures, les mises à jour depuis la 1.1, la restauration effective et les performances avec les modèles destinés à chaque appareil.
