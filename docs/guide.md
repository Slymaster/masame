# Masame 1.3 · Player’s guide

[Masame](../README.md) · [Download](https://github.com/Slymaster/masame/releases/latest) · [Français](guide.fr.md)

[Installation](#installation) · [First steps](#first-steps) · [Study](#study) · [Review](#review) · [Practice](#practice) · [Board and camera](#board-and-camera) · [OGS](#ogs) · [Backups](#backups)

**On first launch**, place a stone to play both sides on the 2D board. No account, model download or game server is required. On a phone, tap the same point twice to confirm a move. The desktop controls start on the right.

[Try the 1.3 tools](1.3.md) · [Compare the six themes](gallery.md) · [Watch Pandanet or try KGS](1.3.md#go-online) · [Packages and checksums](../README.md#download)

## Installation

Select the installer for your computer under **Assets** in the [latest published release](https://github.com/Slymaster/masame/releases/latest). Check its version. GitHub’s source archives, `.sig` files and `.app.tar.gz` update packages are for other uses.

### macOS

Masame requires macOS 13 or later. In **About This Mac**, look for **Chip** or **Processor**. Use the DMG ending in `aarch64.dmg` for Apple Silicon or `x64.dmg` for Intel. Open it, then drag Masame into Applications. The official builds use Developer ID signing and Apple notarization.

KataGo uses Metal on Apple Silicon. The Intel build uses OpenCL with a CPU fallback. We still need reports from physical Intel Macs.

### Windows

Choose the x64 installer ending in `x64-setup.exe`. The Windows release is a preview. It lacks an Authenticode signature, so SmartScreen or an antivirus may flag it. **Keep protection enabled.** If it gets blocked, pause the installation and check the [Windows diagnostics](windows/reliability.md). A successful automated test does not rule out a detection on your machine.

The Windows package includes OpenCL and AVX2 CPU versions of KataGo. An update signature verifies the package in Masame. It is separate from Windows code signing.

### Linux

The x86_64 packages target glibc 2.35 or later. Use the `.deb` for Debian or Ubuntu, the `.rpm` for Fedora or an AppImage if you prefer a single executable. The Linux builds are previews.

- For AppImage, give the file execute permission and keep it somewhere you can write to. Depending on your system you may need `libfuse2` or the `--appimage-extract-and-run` option.
- For a blank window with a proprietary NVIDIA driver, try starting Masame with `WEBKIT_DISABLE_DMABUF_RENDERER=1`.
- For stone sounds, install GStreamer’s good plugins (`gstreamer1.0-plugins-good` on Debian and Ubuntu).
- KataGo can use OpenCL or the CPU. If WebGL 2 is unavailable, Masame uses its 2D board.

### Android and iPhone

On Android 7 or later, choose the signed ARM64 APK. **Masame GitHub** has its own library. To transfer games from another installation, [export your profile](#backups) and check the backup first. The [certificate fingerprint](release-notes/v1.3.0.md#downloads) differs from the SHA-256 of the APK file.

On iPhone, the unsigned ARM64 IPA targets iOS 16.4 or later. Developers need to sign it and supply a matching provisioning profile before installation. GitHub downloads are independent of the stores.

### Updates

Save important records before upgrading. Open **Settings → General → Updates**. The daily check can be switched off. Choose **Install and restart** to download and verify the matching update. You can cancel a download and retry a failed transfer. Only **Download manually on GitHub** opens the release site.

**Coming from a 0.9.0 DEB or RPM?** Install the first 1.0 package in the same format manually. Subsequent updates use the system package manager. They require the standard installation at `/usr/bin/masame`, `pkexec` and a graphical authentication agent. The system handles authorization. Masame never asks for the administrator password.

## First steps

Open **Learn → First steps**. Place a black stone on D4. The four numbered empty intersections are its liberties. Continue through capture, escape, ko and counting, then try a guided 9×9 game. You can revisit an earlier lesson without changing your recorded results.

Choose **Learn → First capture**. Play Black on a small 5×5 board. White replies automatically. To win, fill the last liberty of an opposing stone or group. **Show a hint** marks a point and explains why to play there. **Undo** takes you back to before your previous move, even after a loss.

In **Learn → Today**, choose **Guided 9×9 game** to go from an empty board to counting after two passes. Choose **Free play · Starter** from **Play** or **Learn** to make your own decisions. This opponent runs locally without a model, a clock or a rank. Tap groups to correct their status during counting. You can resume play before confirming the score.

The **Coach** can flag danger before a move, offer a retry after you try or wait until the game ends. You can turn it off. Suggestions based on practice results only take effect if you accept them.

Open **Interactive recap** after a game. Choose a side, replay the moves before a decision and try a defence on the board. Check the group’s liberties and return to the original record with its variations intact. A threatened group might be an intentional sacrifice. KataGo can provide a strategic assessment.

Revisit due positions in **Learn → Today**. Reading saved KataGo cards leaves their schedules unchanged. On phones, **My games** combines title search, favourites, size and status. Use the timeline to jump to a phase or explore the lead graph when estimates are available.

In **Play**, choose a local opponent and the rules. Japanese scoring adds prisoners to territory. Chinese and AGA scoring add living stones to territory. **Auto** restores the suggested komi. Changes apply to the next local game.

![The four liberties of D4 in the first interactive lesson.](images/desktop/step-en.jpg)

You can play locally with a friend, open SGF files and try the rules lessons without a network connection. For the keyboard, press Tab to focus the goban, move with the arrows and use Enter or Space to play. Escape leaves the board. Use ⌘K on Mac or Ctrl+K on Windows and Linux to find a tool, note, capture or move. Alt+1 through Alt+4 switch activities.

## Study

Drop a file on the window or open it with ⌘O or Ctrl+O. In **My games**, choose **Keep this SGF** to add it to the local library. Filter by board size, source, opponent, title, favorite or review status. The eye in the library previews the main line. **Open here** takes you to that position.

### Where did the group lose its last liberty?

[Print both exercises with answers on the back](examples/Masame-D4-EN.pdf) or play through the lines on the board.

1. Open [One last liberty](examples/last-liberty.sgf) in **Study**. Use the fork in the tree to return to move 6.
2. Click White’s stone at D4. Diamonds mark connected stones. Dots mark liberties. Click a column to revisit a change in the group.
3. Try the variation in which Black captures at D5. Choose **Before capture** and test another move. Escape clears the selection without writing a mark into the SGF.

![Following D4 at move 6. Its last liberty is D5.](images/desktop/liberties-en.jpg)

### What if Black changes the order?

Open [Crossroads at D4](examples/crossroads-d4.sgf). Click the eye beside the number of variations. Where there are three or more, the number above either board opens a chooser. Try 4 on the left and 5 on the right. The magnifier under a tree with more than four branches opens the same search from Study.

![Searching the seven lines for D5 with a preview of the matching position.](images/desktop/find-en.jpg)

A number selects a variation. A coordinate finds a move actually played there. Text searches titles and comments. The preview shows the first match per line up to the next fork. Press Enter to choose or Esc to cancel.

Use ← and → to read both lines, Shift for ten steps, or Home for the common position. Each side stops at the next fork or its end. The book below a diagram opens its full comment beside that diagram. Escape closes the note, then the comparison. **Open variation** continues on the selected board at the displayed move.

### Annotate and share

Use **Markup** for shapes, letters, arrows and lines. Escape cancels a line in progress or returns to playing stones. The eye hides your marks for another attempt. Export the SGF to keep your changes. Study stores **one local draft**. Export it before replacing it. If a save fails, keep the window open, export the SGF, free up space and retry.

| In Share | What you keep |
| --- | --- |
| Full SGF | Names, notes, variations, markup and other games in the file |
| Position only | Stones, turn, komi and recognized rules. No continuation, player names, prisoners or ko history. Keep the full SGF to resume or score a game. |
| Kifu | The selected line, numbered in blocks of 100 moves, for printing, PDF via the system dialog or PNG |
| Postcard | A PNG of the displayed position |

## Review

**Analyze** lets you compare two legal moves on boards up to 19×19 without a model. Look at the changed points, captured stones and liberties. With a model you also get KataGo’s visits, possible replies and score estimates. An inconclusive reading can leave the comparison open.

After a game, drag along the lead chart. Click an opening, middle game or endgame section to reach its largest estimated swing. **Compare** takes you to the position before the move. Try your idea before revealing the engine’s choice. Esc returns to the review. For a closer look, open a key moment and play out the continuation.

### KataGo models

Masame includes the engine. **Play against AI** lists the missing models and download size, about 193 MB for a fresh two-model setup. For analysis alone, choose one analysis model. For an opponent that imitates a human rank from 20 kyu to 9 dan, add the human model. Its rank is an estimate and can differ from a server rating.

The recommended list works offline. **Settings → Engine and profile → Networks** checks the current catalogue on request and can verify or repair a model. Downloads come from `media.katagotraining.org`. Masame checks their SHA-256 before use. The [network licence](https://katagotraining.org/network_license/) is separate from the app licence. After setup, play and review run locally.

### Against the computer

Choose a rank, take a handicap of two to nine stones, or try one of six historical styles from 1850 to 2023. KataGo simulates these styles. **Mentor** lets you try again after a costly move without affecting your rating. If you allow the bot to resign, **Continue for practice** opens a separate untimed game so you can play through the endgame and count. The original result stays in your library.

Hold A outside online play to see candidate moves. **Light and Shadow** shows KataGo’s estimate of control on the wood. You can correct suggested dead stones at counting. Open **My games** for reviews, move verdicts, accuracy and replay from memory. [Deleting a local game](library-deletion.md) keeps the exercises you’ve already made.

## Practice

In **Learn → Today**, choose 3, 10 or 25 minutes, or the full ritual. You can set a weekly goal. A review can turn missed moves and life-and-death situations into exercises. An uncertain reading does not count as a miss. In **Progress**, choose a day in the journal or browse past weeks. The monthly letter includes practice even if you played no complete games.

**Counting** offers three 9×9 positions for neutral points, prisoners and komi. Choose an empty region to count it. When you have reviewed games, positions from those games come first. Only estimates from your own positions affect the statistics.

In the joseki and fuseki trainers, try a first lesson or explore moves by point loss and frequency at your level. Practise in different orientations with spaced repetition. For yose, look for the biggest move. In **The Classics**, guess the next move in one of [21 Edo-period games](../public/assets/classics/SOURCES.md). You can also guess moves in games from your own library.

## Board and camera

In 3D, press **V** for Free camera. Right-drag to orbit, Shift + right-drag to pan, scroll or pinch to zoom. **R** recenters, **Q** hides the interface when the position allows it. Press Q or Esc or double-click to return. In Study with the camera fixed, the wheel steps through the selected line.

![Choosing a time of day with the sky control in Workshop.](images/desktop/light-en.jpg)

Under **Workshop → Atmosphere**, slide the sun or choose Auto for local time. Choose a hemisphere for seasonal light. No location is shared. **My workshops** keeps up to eight named combinations of room, materials, lighting and camera. Switching workshops keeps the game in place.

Move the panel to the left or right in **Settings → General → Reading comfort**. Adjust zoom, contrast, motion and sound. The 2D board uses fewer graphics resources.

Explore the [materials and rooms](stones-and-scenes.md), including jade, slate and shell, bamboo, snow and the Honinbo hall. Choose from three goban shapes and six woods. In Free camera against a bot, you can switch the opponent’s hand off in Workshop. The coordinates button and C share one setting across both renderers.

## OGS

On desktop, choose OGS in Play and sign in through your browser. You can look for live or correspondence games, challenge a player, follow a game or open a finished record. Notifications work while Masame is running. On first connection Masame checks the last 24 hours for finished games.

Masame suspends engine assistance during online play and on copies it recognizes as live. This protection also applies when observing a live OGS game. Never analyze an ongoing game in an external copy. If the connection drops, wait for the server position before deciding whether to play again.

## Backups

**Settings → Engine and profile → Profile and backups** exports your games, analyses, exercises, progress, study draft and preferences. The `.masame` archive is **unencrypted**. Keep it private. Sign-ins and model files are excluded. The current size limit is 128 MiB.

When opening a 1.1 profile for the first time, 1.2 tries to keep an independent **Before 1.2** backup. If this fails, export your profile before continuing. Keep your original 1.1 export or the earlier copy for a rollback. Version 1.1 rejects archives containing coach data. Restoring the earlier backup leaves out later progress.

Open a trusted backup to compare it with your profile before confirming. Check for games missing from the archive. Save pending moves as SGF first. Escape cancels. **Previous profile** lets you undo a restore. Keep a separate backup outside the app.

Masame has no telemetry or Masame login. Your library is local. See [Privacy](../PRIVACY.md) for network requests, OGS, update checks and data locations, and [Library deletion](library-deletion.md) for what happens when you remove a game.

## Further reading

[Gallery](gallery.md) · [Build from source](build.md) · [Version 0.9](release-notes/v0.9.0.md) · [Original proposal](proposal.en.md) · [Desktop release checks in French](qualification-1.0.md)

## Credits

- [KataGo](https://github.com/lightvector/KataGo) by David J Wu ("lightvector") and contributors: the engine and its neural networks.
- [@sabaki/go-board](https://github.com/SabakiHQ/go-board) and [@sabaki/sgf](https://github.com/SabakiHQ/sgf) by Yichuan Shen: board logic and SGF parsing.
- [goban](https://github.com/online-go/goban) by Online-Go.com: the OGS client's connection and protocol (`goban-engine`, Apache-2.0).
- [FSRS](https://github.com/open-spaced-repetition) by Open Spaced Repetition: the spaced repetition behind joseki practice (MIT).
- [three.js](https://threejs.org/), [Tauri](https://tauri.app/) and [React](https://react.dev/).
- Wood textures from [ambientCG](https://ambientcg.com/), lighting (HDRI) from [Poly Haven](https://polyhaven.com/) by Greg Zaal, Jarod Guest, Sergej Majboroda, Dario Barresi and Andreas Mischok, stone and ambient sounds from [Freesound](https://freesound.org/) by billhails2, Hongsungbock, MPooman, ellie.vanderlip, Olichite, Nox_Sound, kyles, PhilllChabbb and callmethefoo — all CC0.
- The opponent's hand, made with [MakeHuman](https://static.makehumancommunity.org/)'s CC0 assets and MPFB: see [CREDITS.md](../src-tauri/assets/hand/CREDITS.md).
- Typefaces: Cormorant Garamond and Manrope, under the SIL Open Font License.

## Licence

Masame is released under the [MIT licence](../LICENSE). Third-party components keep their own licences; the full list is in [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md).
