# Contributing to Masame

[Français](#français) · [Player’s guide](docs/guide.md) · [Build from source](docs/build.md)

A reproducible position is often the best bug report. If a move disappears when you change variations, for instance, a small SGF with the two branches and the move number is enough to get started.

## Report a problem

- Search [existing issues](https://github.com/Slymaster/masame/issues) first. Include the app version, system, CPU architecture, installer format, language, 2D or 3D view, steps, expected result and what you saw. For a display issue, include the window size and scaling.
- Use a finished game or a position you created. Remove names, private comments and identifying information from examples and screenshots. Keep profile backups, account details, sign-in links and tokens private. GitHub issues are public.
- For suggestions, describe the position or the part of your routine where you got stuck. Feedback in English or French is welcome.

## Change the code or documentation

1. Follow the [build guide](docs/build.md). Keep the change focused. Add or update a regression test if behaviour changes.
2. For interface changes, check French and English, keyboard navigation, reduced motion and the smallest desktop window (900 × 640). A pair of screenshots of the same position is helpful. Check shared code on mobile when applicable.
3. Keep local games playable offline. Preserve existing SGFs and backups. Keep engine assistance out of active OGS games. Test online behaviour with the [local fixtures](tests/ogs_safety_ui.py).
4. List the checks you ran and what you could not test. Include the source and licence of any assets, problems or game records you add. See [third-party notices](THIRD_PARTY_NOTICES.md) and [game sources](public/assets/classics/SOURCES.md).

## Français

[Guide du joueur](docs/guide.fr.md) · [Compiler Masame](docs/build.md#français)

Pour signaler un problème de lecture, donne une position qu’on peut rejouer. Si un coup disparaît au changement de variante, un petit SGF avec les deux branches et le numéro du coup suffit souvent à reproduire le problème.

### Signaler un problème

- Consulte les [tickets existants](https://github.com/Slymaster/masame/issues). Précise la version de Masame, le système, l’architecture, le format d’installation, la langue et la vue 2D ou 3D. Indique les étapes, le résultat attendu et ce que tu observes. Pour un souci d’affichage, ajoute les dimensions de la fenêtre et le facteur de zoom.
- Utilise une partie terminée ou une position de ta création. Retire les noms, commentaires privés et données identifiantes des exemples et captures. Garde pour toi sauvegardes de profil, identifiants, liens de connexion et jetons. Les tickets GitHub sont publics.
- Pour une suggestion, explique à quel moment de ta partie ou de ton étude tu as rencontré une difficulté. Tu peux écrire en français ou en anglais.

### Modifier le code ou la documentation

1. Suis le [guide de compilation](docs/build.md#français). Garde un objectif précis par contribution. Si le comportement change, ajoute ou adapte un test de régression.
2. Pour l’interface, vérifie les deux langues, le clavier, la réduction des animations et la taille minimale de fenêtre sur ordinateur (900 × 640). Deux captures de la même position facilitent la comparaison. Vérifie les effets sur mobile si le code est partagé.
3. Préserve le jeu hors ligne, les SGF et les sauvegardes existantes. Garde les parties OGS en cours à l’écart de l’assistance du moteur. Utilise les [simulations locales](tests/ogs_safety_ui.py) pour le jeu en ligne.
4. Précise tes vérifications et leurs limites. Donne la provenance et la licence des ressources, problèmes et parties ajoutés. Consulte les [licences tierces](THIRD_PARTY_NOTICES.md) et les [sources des parties](public/assets/classics/SOURCES.md).
