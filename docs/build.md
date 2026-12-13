# Build Masame on desktop · Compiler Masame sur ordinateur

[English](#english) · [Français](#français) · [CI](../.github/workflows/build.yml) · [iOS and Android](mobile-release.md)

## English

To play, [download the desktop app](https://github.com/Slymaster/masame/releases/latest). To change it, use Node.js 22, the pnpm version in [package.json](../package.json), stable Rust and the [Tauri 2 tools for your platform](https://v2.tauri.app/start/prerequisites/). Use the same revision for the UI, engine scripts and Rust code. A fresh clone starts on the default branch. Switch to the branch or tag you want to test before installing.

1. [Get the source](#source).
2. Build the engine for [Apple Silicon](#apple-silicon), [Intel Mac](#intel-mac), [Windows](#windows) or [Linux](#linux). The last command in each block builds a local package. You can skip that command for development.
3. [Run the app and tests](#checks). The first build downloads dependencies. Local builds do not need a signing key or a KataGo model.

The scripts pin their engine sources or verify the downloaded binaries. Keep those checks when using a local cache. The [release workflow](../.github/workflows/build.yml) signs official updater packages separately.

## Français

Pour jouer, [télécharge Masame](https://github.com/Slymaster/masame/releases/latest). Pour contribuer, installe Node.js 22, la version de pnpm indiquée dans [package.json](../package.json), Rust stable et les [outils Tauri 2 de ton système](https://v2.tauri.app/start/prerequisites/). L’interface, les scripts du moteur et le code Rust doivent provenir de la même révision. Après le clonage, choisis la branche ou le tag à vérifier avant d’installer les dépendances.

1. [Récupère les sources](#source).
2. Prépare le moteur pour [Apple Silicon](#apple-silicon), [Mac Intel](#intel-mac), [Windows](#windows) ou [Linux](#linux). La dernière commande de chaque bloc crée le paquet local. Elle est facultative pour développer.
3. [Lance l’application et les tests](#checks). La première compilation télécharge les dépendances. Tu peux compiler sans clé de signature ni modèle KataGo.

Les scripts vérifient la révision du moteur ou l’intégrité des binaires téléchargés. Conserve ces contrôles si tu utilises un cache local. La [procédure de distribution](../.github/workflows/build.yml) signe les paquets de mise à jour séparément.

## Source

```sh
git clone https://github.com/Slymaster/masame.git
cd masame
```

From the repository root · Depuis la racine du dépôt

```sh
pnpm install --frozen-lockfile
```

## Apple Silicon

macOS 13+ · Xcode, Swift, Metal, CMake, Ninja, pkg-config, curl, Git

```sh
scripts/build-katago.sh
pnpm tauri build --bundles app,dmg
```

[Metal engine build](../scripts/build-katago.sh) · [Benchmark](katago-benchmark.md)

## Intel Mac

macOS 13+ · OpenCL + CPU · Xcode, CMake, Ninja, curl, Git

On Apple Silicon, the checks run under Rosetta. Sur Apple Silicon, les vérifications s’exécutent sous Rosetta.

```sh
rustup target add x86_64-apple-darwin
scripts/build-katago-macos-x86_64.sh
pnpm tauri build --target x86_64-apple-darwin --config src-tauri/tauri.macos-x86_64.conf.json --bundles app,dmg
```

For an Intel target, use the same `--target` and `--config` arguments with `pnpm tauri dev`. Pour la cible Intel, reprends ces deux options avec `pnpm tauri dev`.

## Windows

x64 · PowerShell 7 · Visual Studio C++ Build Tools, WebView2 · OpenCL + CPU AVX2

```powershell
pwsh -File scripts/fetch-windows-engine.ps1
pnpm tauri build --bundles nsis
```

[Engine checksums](../scripts/fetch-windows-engine.ps1) · [Installer diagnostics](windows/reliability.md)

## Linux

x86_64 · Ubuntu 22.04 · OpenCL + CPU AVX2/FMA

```sh
sudo apt-get update
sudo apt-get install -y build-essential curl git file libssl-dev libayatana-appindicator3-dev \
  libwebkit2gtk-4.1-dev libxdo-dev librsvg2-dev patchelf rpm libarchive-tools \
  ninja-build cmake zlib1g-dev libeigen3-dev ocl-icd-opencl-dev opencl-headers
scripts/build-katago-linux.sh
pnpm tauri build --bundles appimage,deb,rpm
```

## Checks

For a native build, once the engine is in place · Sur la plateforme native, une fois le moteur préparé

```sh
pnpm test
pnpm build
node scripts/third-party-licenses.mjs
cargo test --locked --manifest-path src-tauri/Cargo.toml
pnpm tauri dev
```

Intel target on macOS · Cible Intel sur macOS

```sh
TAURI_CONFIG="$(cat src-tauri/tauri.macos-x86_64.conf.json)" \
  cargo test --locked --manifest-path src-tauri/Cargo.toml --target x86_64-apple-darwin
pnpm tauri dev --target x86_64-apple-darwin --config src-tauri/tauri.macos-x86_64.conf.json
```

[Contributing](../CONTRIBUTING.md) · [Validation sur ordinateur](qualification-1.0.md) · [Licences](../THIRD_PARTY_NOTICES.md)
