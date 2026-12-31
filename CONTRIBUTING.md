# Contributing to Masame

[Français](#français) · [Masame 1.3](docs/1.3.md) · [Build from source](docs/build.md) · [Privacy](PRIVACY.md#english)

A small, reproducible position often makes the best bug report. If a move disappears when you change variations, a short SGF with the two branches and the move number may be enough. Reports and suggestions in English or French are welcome.

## Report a problem

- Search [existing issues](https://github.com/Slymaster/masame/issues) first. Include the Masame version, operating system, device or CPU architecture, installation format, steps, expected result and actual behaviour.
- For a display issue, give the interface language, theme, 2D or 3D mode, window size and scale. For online play, name the service and the step that failed, such as signing in, finding a game or confirming a move.
- GitHub issues are public. Use a finished game you may share or a position you created. Remove names, comments and identifying details from SGFs and screenshots. Keep profile backups, passwords, session cookies, tokens and sign-in links private.
- For a suggestion, describe what you were trying to do and where it became difficult.

## Change the code or documentation

1. Follow the [build guide](docs/build.md) and keep each change focused. Add a regression test for changed behaviour. In your pull request, describe the checks you ran and any gaps.
2. Preserve offline play, existing settings, SGF annotations and backups. A new profile starts in **Automatic** with a 2D kaya board, a cream background, red accents and the desktop panel on the right. Check both a clean start and an upgrade.
3. For interface changes, test keyboard navigation, reduced motion, the 900 × 640 minimum desktop window and a narrow phone layout. Compare the same position across themes. Check that long labels and East Asian text remain readable.
4. Keep all nine languages in sync. The [dictionaries](src/i18n/) cover English, French, Spanish, Brazilian Portuguese, Simplified Chinese, Korean, Japanese, Italian and German. For inline messages, check the call to the [translation helper](src/i18n/ui.ts) and the [additional translations](src/i18n/inline.ts). Preserve placeholders and use the [language tests](src/i18n/extended.test.ts) to check switching and formatting.
5. Keep analysis out of live play and protected copies. OGS is desktop-only. KGS matchmaking is experimental and unranked. Pandanet / IGS is limited to guest observation over unencrypted TCP. Never send personal credentials over that connection. Document any changes in network behaviour in [Privacy](PRIVACY.md).
6. Credit the source and licence of any assets, fonts, problems or records you add. See [third-party notices](THIRD_PARTY_NOTICES.md) and [game sources](public/assets/classics/SOURCES.md).

## Choose a test

Run `pnpm test` for the TypeScript suite. For a focused check, use `pnpm exec vitest run src/i18n src/study13 src/archives src/kgs src/pandanet`. The [build guide](docs/build.md#checks) covers native tests.

With the development server running, follow the instructions in the [1.3 interface tests](tests/version13_ui.py), [camera tests](tests/theme_camera_ui.py), [online room simulations](tests/online_rooms_ui.py) or [OGS safeguards](tests/ogs_safety_ui.py). Use simulated replies for automated online tests. A simulated game does not establish that a real KGS account can complete a game.

## Français

[Masame 1.3](docs/1.3.fr.md) · [Compiler Masame](docs/build.md#français) · [Confidentialité](PRIVACY.md#français)

Une position facile à rejouer est souvent le meilleur rapport de bug. Si un coup disparaît quand tu changes de variante, un petit SGF contenant les deux branches et le numéro du coup peut suffire. Tu peux écrire en français ou en anglais.

### Signaler un problème

- Consulte les [tickets existants](https://github.com/Slymaster/masame/issues). Précise la version de Masame, le système, l’appareil ou l’architecture du processeur, le format d’installation, les étapes, le résultat attendu et ce que tu observes.
- Pour un souci d’affichage, indique la langue, le thème, la vue 2D ou 3D, les dimensions de la fenêtre et l’échelle. Pour le jeu en ligne, précise le service et l’étape qui échoue, par exemple la connexion, la recherche d’un adversaire ou la confirmation d’un coup.
- Les tickets GitHub sont publics. Utilise une partie terminée que tu peux partager ou une position de ta création. Retire les noms, commentaires et données identifiantes des SGF et des captures. Garde pour toi les sauvegardes de profil, mots de passe, cookies de session, jetons et liens de connexion.
- Pour une suggestion, explique ce que tu voulais faire et à quel moment tu as rencontré une difficulté.

### Modifier le code ou la documentation

1. Suis le [guide de compilation](docs/build.md#français) et garde un objectif précis par contribution. Ajoute un test de régression si le comportement change. Dans ta proposition, indique les contrôles effectués et leurs limites.
2. Préserve le jeu hors ligne, les réglages existants, les annotations SGF et les sauvegardes. Un nouveau profil démarre en mode **Automatique** avec un goban 2D en kaya, un fond crème, des accents rouges et le panneau à droite sur ordinateur. Vérifie le premier démarrage et la mise à jour.
3. Pour l’interface, teste la navigation au clavier, la réduction des animations, la fenêtre minimale de 900 × 640 sur ordinateur et un écran de téléphone étroit. Compare une même position dans les différents thèmes. Vérifie la lisibilité des libellés longs et des caractères asiatiques.
4. Maintiens les neuf langues à jour. Les [dictionnaires](src/i18n/) couvrent l’anglais, le français, l’espagnol, le portugais du Brésil, le chinois simplifié, le coréen, le japonais, l’italien et l’allemand. Pour les messages insérés dans les composants, vérifie l’appel à la [fonction de traduction](src/i18n/ui.ts) et les [traductions complémentaires](src/i18n/inline.ts). Conserve les paramètres des messages et vérifie le changement de langue et les formats avec les [tests linguistiques](src/i18n/extended.test.ts).
5. Maintiens l’assistance désactivée pendant le jeu en direct et sur les copies protégées. OGS reste réservé à l’ordinateur. La recherche de parties KGS est expérimentale et limitée aux parties non classées. Pandanet / IGS permet uniquement l’observation en invité sur une connexion TCP en clair. N’y transmets jamais d’identifiants personnels. Documente tout changement des échanges réseau dans la [politique de confidentialité](PRIVACY.md#français).
6. Indique la provenance et la licence des ressources, polices, problèmes et parties ajoutés. Consulte les [licences tierces](THIRD_PARTY_NOTICES.md) et les [sources des parties](public/assets/classics/SOURCES.md).

### Choisir un test

Lance `pnpm test` pour la suite TypeScript. Pour une vérification ciblée, utilise `pnpm exec vitest run src/i18n src/study13 src/archives src/kgs src/pandanet`. Le [guide de compilation](docs/build.md#checks) présente les tests natifs.

Une fois le serveur de développement lancé, suis les indications des [tests d’interface 1.3](tests/version13_ui.py), des [tests de caméra](tests/theme_camera_ui.py), des [simulations de salons en ligne](tests/online_rooms_ui.py) ou des [protections OGS](tests/ogs_safety_ui.py). Utilise des réponses simulées pour automatiser les tests en ligne. Une simulation ne valide pas le déroulement complet d’une partie avec un véritable compte KGS.
