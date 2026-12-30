<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/desktop/masame-dusk.jpg">
    <img width="100%" src="docs/images/desktop/masame-day.jpg" alt="Masame. Shusaku’s 127th move against Gennan Inseki on a kaya board.">
  </picture>
</h1>

<p align="center">
  <strong><a href="https://github.com/Slymaster/masame/releases/latest">Download Masame</a></strong>
  &nbsp; · &nbsp; <a href="docs/release-notes/v1.1.0.md">What’s new in 1.1</a>
  &nbsp; · &nbsp; <a href="docs/guide.md">Player’s guide</a>
  &nbsp; · &nbsp; <a href="README.fr.md" lang="fr">Français</a>
</p>

**Masame is a free, open-source Go board for macOS, Windows, Linux, iPhone and Android.** Play a friend, study an SGF or try a 9×9 lesson offline. Download a model to review your own games with [KataGo](https://github.com/lightvector/KataGo) on your computer.[^remote] No Masame account required.

| Your device | File to choose in [the latest release](https://github.com/Slymaster/masame/releases/latest) |
| --- | --- |
| Mac · macOS 13+ | `aarch64.dmg` for Apple Silicon or `x64.dmg` for Intel |
| Windows · x64 | `x64-setup.exe` · [unsigned installer](docs/guide.md#windows) |
| Linux · x86_64 | `.AppImage`, `.deb` or `.rpm` · [requirements](docs/guide.md#linux) |
| Android · ARM64 | Signed **Masame GitHub** APK with separate app data |
| iPhone · iOS 16.4+ | Unsigned developer IPA, requires Apple signing and provisioning |

The examples below use **Masame 1.0**. Check the version on the download page. [Upgrading from 0.9?](docs/guide.md#updates)

## Two moves, one escape

Black plays D6 on the left and C5 on the right. White extends at D5 on both boards. Each white group has two liberties, marked A and B. **Which liberty is in the same place on both boards?**

![Masame comparing variations 4 and 5 at move 8. A is left of the white group on one board and above it on the other.](docs/images/desktop/crossroads-en.jpg)

<details>
<summary><strong>Check your answer and see move 9</strong></summary>

**B, at E5.** On the left, Black now fills C5. On the right, Black fills D6. The two positions match, and the only liberty left for White is E5. The last-move marks still point to different stones.

![The same group of two white stones in atari, with the note from variation 5 beside the board.](docs/images/desktop/reading-en.jpg)

</details>

[Download Crossroads at D4](https://github.com/Slymaster/masame/raw/fd0e285bf8d25301dc59927a815c4fefbaf2b9a7/docs/examples/crossroads-d4.sgf) · [Read the SGF](docs/examples/crossroads-d4.sgf) · [Printable lesson (PDF)](docs/examples/Masame-D4-EN.pdf)

Open the file with <kbd>⌘</kbd> + <kbd>O</kbd> or <kbd>Ctrl</kbd> + <kbd>O</kbd>. Choose **Study** and click the eye beside the variation count. Use the numbers above the boards to select **4** and **5**. Step through both lines with <kbd>←</kbd> and <kbd>→</kbd>. You can do this without KataGo.

## At the board

![Masame in free camera mode with the 1846 game open and the four desktop activities beside the goban.](docs/images/desktop/seat-en.jpg)

*Masame* (柾目) means the straight grain of quartersawn wood. The board above shows [Shusaku’s game against Gennan Inseki](public/assets/classics/ear-reddening-1846.sgf) at move 127. Press <kbd>V</kbd> to move the 3D camera, <kbd>R</kbd> to recenter it or <kbd>Q</kbd> to hide the interface. The 2D board works without WebGL. [See the workshop and lessons](docs/gallery.md).

- **Play** on 9×9, 13×13 or 19×19. Choose a KataGo opponent or [play on OGS](docs/guide.md#ogs). Engine assistance is disabled during online games.
- **Study** a position. Follow a group’s liberties, annotate a branch or export a diagram without revealing the next move.
- **Analyze** a finished game. Try a different move before looking at KataGo’s reply and score estimate.
- **Practice** with [First steps](docs/guide.md#first-steps), then revisit positions from your games with spaced repetition.

[Explore version 1.1](docs/release-notes/v1.1.0.md#english) · First capture on 5×5, local rules and four interface languages.

## Project

[Build from source](docs/build.md) · [Contribute](CONTRIBUTING.md) · [Report an issue](https://github.com/Slymaster/masame/issues/new) · [Privacy](PRIVACY.md)

[MIT licence](LICENSE) · [Credits](docs/guide.md#credits) · [Third-party notices](THIRD_PARTY_NOTICES.md) · [Game sources](public/assets/classics/SOURCES.md)

[^remote]: You can also send positions to a [remote engine you configure yourself](PRIVACY.md#remote-engine).
