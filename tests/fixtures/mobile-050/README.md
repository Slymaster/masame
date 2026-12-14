# Mobile 0.5.0 upgrade fixture

The iOS and Android 0.5.0 tags both resolve to `6e942f0`. These five files are
synthetic. They were produced with that revision's TypeScript `keep`,
`noteReview`, `patch` and `snapshot` functions and written by its Rust
`Library`, without Tauri or a device. The game review contains simulated
engine values. No player data or network weights are included.

The saved 9×9 game follows the second variation at move three. The cursor is
on move four, White is a 5 kyu bot and both clocks are paused. The imported
game contains two variations, a Unicode comment, a triangle, a result and
an analysis with one missing score. This store predates per-game
`*.entry.json` files and `entry.resume`.

Run `cargo test --locked --manifest-path tests/library-native/Cargo.toml mobile_050`
to test a fresh copy in a temporary directory.

Run `pnpm exec vitest run tests/fixtures/mobile-050` to exercise the 1.0
record parser, paused game recovery and first save using a simulated native
bridge. The old review has no v2 classification data. Recompute it locally
to enable the detailed classifications.
