<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/desktop/masame-dusk.jpg">
    <img width="100%" src="docs/images/desktop/masame-day.jpg" alt="Masame. Le coup 127 de Shūsaku face à Gennan Inseki sur un goban en kaya.">
  </picture>
</h1>

<p align="center">
  <strong><a href="https://github.com/Slymaster/masame/releases/latest">Télécharger Masame</a></strong>
  &nbsp; · &nbsp; <a href="docs/release-notes/v1.1.0.md#français">Nouveautés de la 1.1</a>
  &nbsp; · &nbsp; <a href="docs/guide.fr.md">Guide du joueur</a>
  &nbsp; · &nbsp; <a href="README.md" lang="en">English</a>
</p>

**Masame est un jeu de go libre et gratuit pour macOS, Windows, Linux, iPhone et Android.** Joue à deux, étudie un SGF ou découvre les règles sur un 9×9 hors ligne. Télécharge un modèle pour revoir tes parties avec [KataGo](https://github.com/lightvector/KataGo) sur ton ordinateur.[^remote] Aucun compte Masame à créer.

| Ton appareil | Fichier à choisir dans [la dernière version](https://github.com/Slymaster/masame/releases/latest) |
| --- | --- |
| Mac · macOS 13+ | `aarch64.dmg` pour Apple Silicon ou `x64.dmg` pour Intel |
| Windows · x64 | `x64-setup.exe` · [installeur non signé](docs/guide.fr.md#windows) |
| Linux · x86_64 | `.AppImage`, `.deb` ou `.rpm` · [prérequis](docs/guide.fr.md#linux) |
| Android · ARM64 | APK signé **Masame GitHub**, avec ses propres données |
| iPhone · iOS 16.4+ | IPA non signé pour développeurs, signature et profil Apple requis |

Les exemples ci-dessous utilisent **Masame 1.0**. Vérifie le numéro sur la page de téléchargement. [Tu utilises la 0.9 ?](docs/guide.fr.md#mises-à-jour)

## Deux coups, une seule sortie

Noir joue D6 à gauche et C5 à droite. Sur les deux gobans, Blanc s’étend en D5. Les lettres A et B indiquent les deux libertés de chaque groupe blanc. **Quelle liberté est au même endroit dans les deux variantes ?**

![Masame compare les variantes 4 et 5 au coup 8. Le repère A est à gauche du groupe blanc sur un goban et au-dessus sur l’autre.](docs/images/desktop/crossroads-fr.jpg)

<details>
<summary><strong>Vérifier ta réponse et voir le coup 9</strong></summary>

**B, en E5.** Noir ferme maintenant C5 à gauche et D6 à droite. Les deux positions se rejoignent. Blanc n’a plus qu’une liberté, en E5. Le repère du dernier coup distingue encore les deux ordres de jeu.

![Les deux pierres blanches en atari et la note de la variante 5 à côté du goban.](docs/images/desktop/reading-fr.jpg)

</details>

[Télécharger Le carrefour de D4](https://github.com/Slymaster/masame/raw/fd0e285bf8d25301dc59927a815c4fefbaf2b9a7/docs/examples/carrefour-d4.sgf) · [Lire le SGF](docs/examples/carrefour-d4.sgf) · [Fiche à imprimer (PDF)](docs/examples/Masame-D4-FR.pdf)

Ouvre le fichier avec <kbd>⌘</kbd> + <kbd>O</kbd> ou <kbd>Ctrl</kbd> + <kbd>O</kbd>. Choisis **Étudier** et clique sur l’œil à côté du nombre de variantes. Sélectionne les lignes **4** et **5** à l’aide des numéros au-dessus des gobans. Parcours les deux suites avec <kbd>←</kbd> et <kbd>→</kbd>. Cet exercice fonctionne sans KataGo.

## Devant le goban

![La partie de 1846 en caméra libre, avec les quatre activités de Masame à côté du goban.](docs/images/desktop/seat-fr.jpg)

*Masame* (柾目) désigne le fil droit du bois coupé sur quartier. Le goban montre [la partie de Shūsaku face à Gennan Inseki](public/assets/classics/ear-reddening-1846.sgf) au coup 127. Appuie sur <kbd>V</kbd> pour libérer la caméra 3D, <kbd>R</kbd> pour la recentrer ou <kbd>Q</kbd> pour masquer l’interface. Le goban 2D fonctionne sans WebGL. [Voir l’Atelier et les leçons en images](docs/gallery.fr.md).

- **Jouer** en 9×9, 13×13 ou 19×19. Choisis un adversaire KataGo ou [joue sur OGS](docs/guide.fr.md#ogs). L’aide du moteur est désactivée pendant les parties en ligne.
- **Étudier** une position. Suis les libertés d’un groupe, annote une branche ou envoie un diagramme sans dévoiler la suite.
- **Analyser** une partie terminée. Essaie un autre coup avant de consulter la réponse et l’estimation du score de KataGo.
- **S’entraîner** avec les [Premiers gestes](docs/guide.fr.md#premiers-gestes), puis retrouver des positions de tes parties par répétition espacée.

[Découvrir la 1.1](docs/release-notes/v1.1.0.md#français) · Première capture sur 5×5, règles locales et interface en quatre langues.

## Le projet

[Compiler depuis les sources](docs/build.md#français) · [Contribuer](CONTRIBUTING.md#français) · [Signaler un problème](https://github.com/Slymaster/masame/issues/new) · [Vie privée](PRIVACY.md)

[Licence MIT](LICENSE) · [Remerciements](docs/guide.fr.md#remerciements) · [Composants tiers](THIRD_PARTY_NOTICES.md) · [Sources des parties](public/assets/classics/SOURCES.md)

[^remote]: Tu peux aussi envoyer des positions à un [moteur distant que tu configures toi-même](PRIVACY.md#moteur-distant).
