<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/1.3/night.jpg">
    <img width="100%" src="docs/images/1.3/day.jpg" alt="Masame 1.3 · A Go board for play and study. Shūsaku’s move 127, K11.">
  </picture>
</h1>

<p align="center">
  <strong><a href="#download">Download 1.3.1</a></strong>
  &nbsp; · &nbsp; <a href="docs/gallery.md">Six themes</a>
  &nbsp; · &nbsp; <a href="docs/1.3.md">Try move 127</a>
  &nbsp; · &nbsp; <a href="docs/guide.md">Player’s guide</a>
  &nbsp; · &nbsp; <a href="README.fr.md">Français</a>
</p>

**Masame is a free, open-source Go board for desktop and phone.** Put down the first stone, pass the board to a friend or learn by playing a guided 9×9 game. Open a record from your club and follow one fight across the board. All of this works offline, without an account or a model download.

## Download

| Platform | Install Masame 1.3.1 |
| --- | --- |
| macOS 13+ | [Apple Silicon](https://github.com/Slymaster/masame/releases/download/v1.3.1/Masame_1.3.1_aarch64.dmg) · [Intel](https://github.com/Slymaster/masame/releases/download/v1.3.1/Masame_1.3.1_x64.dmg) · signed and notarized |
| Windows x64 | [Setup](https://github.com/Slymaster/masame/releases/download/v1.3.1/Masame_1.3.1_x64-setup.exe) · no Authenticode signature |
| Linux x86_64 | [AppImage](https://github.com/Slymaster/masame/releases/download/v1.3.1/Masame_1.3.1_amd64.AppImage) · [DEB](https://github.com/Slymaster/masame/releases/download/v1.3.1/Masame_1.3.1_amd64.deb) · [RPM](https://github.com/Slymaster/masame/releases/download/v1.3.1/Masame-1.3.1-1.x86_64.rpm) |
| Android 7+ · ARM64 | [Signed APK](https://github.com/Slymaster/masame/releases/download/v1.3.1/Masame_1.3.1_android_arm64.apk) · installs separately as Masame GitHub |
| iPhone · iOS 16.4+ | [Unsigned developer IPA](https://github.com/Slymaster/masame/releases/download/v1.3.1/Masame_1.3.1_iphone_arm64_unsigned.ipa) · requires Apple signing and provisioning |

[SHA-256 checksums](https://github.com/Slymaster/masame/releases/download/v1.3.1/SHA256SUMS.txt) · [Installation](docs/guide.md#installation) · [Release notes in nine languages](https://github.com/Slymaster/masame/releases/tag/v1.3.1)

## The first stone

A new installation opens on a 19×19 kaya board with Japanese stones, a linen background and the controls on the right. Place a stone anywhere. On a phone, tap once to preview and again to confirm. The controls sit below the board.

[![Masame on first launch. The local board is ready alongside First steps, Play together and Play against AI.](docs/images/1.3/first.jpg)](docs/1.3.md)

- **New to Go?** Open [First steps](docs/guide.md#first-steps). Learn how to capture a stone, practise on 5×5 and count your first 9×9 game.
- **At the club?** Play both colours, open an SGF or print a [short lesson on liberties](docs/examples/Masame-D4-EN.pdf). Save and compare variations.
- **Reviewing a game?** Try your own reply before asking [KataGo](docs/guide.md#katago-models). Its optional models run locally after download.

## Which stones led to K11?

Open the game report with its lead graph on desktop. Select **#** next to **Compare** to follow the last ten moves. Select **#10** to see the full sequence, then **#All** to clear the numbers. In a ko, look below the timeline for earlier moves on the same point.

[![Move 127 of Shūsaku vs Gennan Inseki in 1846. The 3D board shows the last ten moves.](docs/images/1.3.1/review-en.jpg)](docs/release-notes/v1.3.1.md#english)

On a phone, tap **First move** or **Last move** below the graph to jump between the opening and the final position. Thanks to [Karron Qiu](https://github.com/karronqiu) for [these review tools](https://github.com/Slymaster/masame/pull/101).

## Six ways to read the same game

The position below is from [Shūsaku versus Gennan Inseki, 1846](public/assets/classics/ear-reddening-1846.sgf). Black has just played K11. Open **Settings → Themes** or press <kbd>Shift</kbd> + <kbd>T</kbd> on desktop. Select a theme to see both screen sizes.

| [Céladon](docs/gallery.md#céladon) | [Indigo](docs/gallery.md#indigo) | [Washi](docs/gallery.md#washi) |
| :---: | :---: | :---: |
| [![Céladon · Pale green page and kaya](docs/images/1.3/celadon.jpg)](docs/gallery.md#céladon) | [![Indigo · Six moves in the margin](docs/images/1.3/indigo.jpg)](docs/gallery.md#indigo) | [![Washi · Ink on ivory paper](docs/images/1.3/washi.jpg)](docs/gallery.md#washi) |
| Pale green page and kaya | Six moves in the margin | Ink on ivory paper |

| [Laque](docs/gallery.md#laque) | [Brume](docs/gallery.md#brume) | [Prune](docs/gallery.md#prune) |
| :---: | :---: | :---: |
| [![Laque · Katsura and two bowls](docs/images/1.3/laque.jpg)](docs/gallery.md#laque) | [![Brume · A timeline below the grid](docs/images/1.3/brume.jpg)](docs/gallery.md#brume) | [![Prune · A star on the last move](docs/images/1.3/prune.jpg)](docs/gallery.md#prune) |
| Katsura and two bowls | A timeline below the grid | A star on the last move |

[Compare all six on desktop and phone](docs/gallery.md) · Each changes the lettering, board, stones and reading layout. **Automatic** restores the original look. Switching to 3D and back keeps your 2D board. Choose the left or right side under **Settings → Reading comfort**.

## What happens after K11?

Choose **Indigo** and open **The Classics → The ear-reddening game** in the theme gallery. At move 127, turn on **Local moves**. Advance one step with the 5×5 square in the centre.

<details>
<summary><strong>Where does Masame take you?</strong></summary>

The next change in the square is move **136**. Return to 127 and replay the eight intervening moves. Then use **Overlay** to pin the original position and follow the differences.

[![Indigo shows move 127 and a selectable list of recent moves.](docs/images/1.3/indigo.jpg)](docs/1.3.md#try-it-in-a-minute)

</details>

Try [Find a shape and Two voices](docs/1.3.md#study-a-record-offline) to match a corner across games or compare two teachers’ comments on the same sequence. In **My games**, filter by SGF origin and check possible duplicates before saving.

### A lesson for your phone

<p align="center">
  <a href="docs/images/1.3/lesson-local.jpg"><img src="docs/images/1.3/lesson-local.jpg" width="23%" alt="Indigo follows the central square from move 127 to 136."></a>
  <a href="docs/images/1.3/lesson-layer.jpg"><img src="docs/images/1.3/lesson-layer.jpg" width="23%" alt="Washi outlines nine occupied points since move 127."></a>
  <a href="docs/images/1.3/lesson-shape.jpg"><img src="docs/images/1.3/lesson-shape.jpg" width="23%" alt="Céladon finds a corner at move 120 and shows the next three moves."></a>
  <a href="docs/images/1.3/lesson-voices.jpg"><img src="docs/images/1.3/lesson-voices.jpg" width="23%" alt="Prune compares question A and answer B at K11."></a>
</p>

[Questions · SGF A](https://github.com/Slymaster/masame/raw/develop/docs/examples/K11-en-A.sgf) &nbsp; · &nbsp; [Answers · SGF B](https://github.com/Slymaster/masame/raw/develop/docs/examples/K11-en-B.sgf)

Open the questions in Masame, select **Two voices → Open SGF B** and choose the answers. Both files keep all 325 moves of the game. [Follow the lesson](docs/1.3.md#k11-in-four-questions).

## Two moves, one escape

Black plays D6 on the left and C5 on the right. White extends at D5 on both boards. Each white group has two liberties, marked A and B. **Which liberty is in the same place on both boards?**

![Masame comparing variations 4 and 5 at move 8. A is left of the white group on one board and above it on the other.](docs/images/desktop/crossroads-en.jpg)

<details>
<summary><strong>Check your answer and see move 9</strong></summary>

**B, at E5.** On the left, Black now fills C5. On the right, Black fills D6. The two positions match, and the only liberty left for White is E5. The last-move marks still point to different stones.

![The same group of two white stones in atari, with the note from variation 5 beside the board.](docs/images/desktop/reading-en.jpg)

</details>

[Download Crossroads at D4](https://github.com/Slymaster/masame/raw/v1.3.1/docs/examples/crossroads-d4.sgf) · [Read the SGF](docs/examples/crossroads-d4.sgf) · [Printable lesson (PDF)](docs/examples/Masame-D4-EN.pdf)

Open the file with <kbd>⌘</kbd> + <kbd>O</kbd> or <kbd>Ctrl</kbd> + <kbd>O</kbd>. Choose **Study** and click the eye beside the variation count. Use the numbers above the boards to select **4** and **5**. Step through both lines with <kbd>←</kbd> and <kbd>→</kbd>. You can do this without KataGo.

## Online play is optional

| Service | Access in Masame |
| --- | --- |
| [OGS](docs/guide.md#ogs) | Live and correspondence games, observation and records. Desktop. |
| [KGS](docs/1.3.md#kgs--experimental) | Experimental unranked play over HTTPS on Masame’s goban. Desktop and phone. Simulated game flow tested. A complete live game remains unverified. |
| [Pandanet / IGS](docs/1.3.md#pandanet--guest-observation) | Live public games, guest observation only. Desktop and phone. Unencrypted guest connection, no personal credentials. |

Local games and the library stay on your device. Desktop update checks can be disabled. See [network access and privacy](PRIVACY.md#english) and [how to back up a profile](docs/guide.md#backups).

## Around the board

*Masame* (柾目) refers to the straight grain of quartersawn wood. In the [3D workshop](docs/guide.md#board-and-camera), change the light, stones and camera. Press <kbd>V</kbd> for free camera, <kbd>R</kbd> to recenter and <kbd>Q</kbd> to hide the controls.

[![The 3D board in free camera mode, from the workshop archive.](docs/images/desktop/seat-en.jpg)](docs/gallery.md#archive)

**Interface languages** &nbsp; English · Français · Español · Português do Brasil · 简体中文 · 日本語 · 한국어 · Italiano · Deutsch. Some historical notes fall back to English.

[Build from source](docs/build.md) · [Contribute or help translate](CONTRIBUTING.md) · [Report a problem](https://github.com/Slymaster/masame/issues/new) · [Release history](https://github.com/Slymaster/masame/releases)

[MIT licence](LICENSE) · [Credits](docs/guide.md#credits) · [Third-party notices](THIRD_PARTY_NOTICES.md) · [Sources for the classic games](public/assets/classics/SOURCES.md)
