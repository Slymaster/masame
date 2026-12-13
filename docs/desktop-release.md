# Desktop release checklist

[Builds](build.md) · [Desktop checks](qualification-1.0.md) · [Workflow](../.github/workflows/build.yml)

A desktop tag is public immediately. Creating a release draft and publishing a release are separate actions. Leave the draft unpublished until the maintainer approves distribution.

## Choose how to deliver the packages

Ordinary builds never use the signing environment. A desktop tag matching `v<version>` uses the protected `release` environment for Developer ID, Apple notarization and updater signatures. Confirm the version in `package.json`, `src-tauri/Cargo.toml` and `src-tauri/tauri.conf.json`, and check that the release notes use links that work away from the source tree.

- **Standard delivery** uses the existing Actions artifacts and creates a GitHub draft automatically. People with read access can [download workflow artifacts](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/download-workflow-artifacts), even before the draft is published.
- **Private review** uses an [age](https://github.com/FiloSottile/age) recipient. Only encrypted packages leave the four build jobs. The workflow skips the automatic release job. Assemble the draft locally after verifying the files. Source code, tag, build status, package names and digests remain public.

For private review, keep the age identity under the maintainer’s control. Put one classic X25519 **public recipient** in a `Masame-Review-Key` trailer on the commit to tag. Use `git commit --trailer "Masame-Review-Key: $recipient"` with a public `age1…` value. Never put the secret identity in Git, Actions, logs or the release. The tagged commit determines the route. Amending, rebasing or squashing can change it.

Run the following checks on the exact revision. The first command must print `review` for a private handoff.

```sh
python -B scripts/release_review.py mode
python -B scripts/test_release_review.py --native
actionlint .github/workflows/build.yml
```

On a branch push, the review tests use random fixtures and a throwaway identity. A tag uses the production build and checks. If a reviewer loses access to the original identity, a maintainer can supply another public recipient through the `MASAME_REVIEW_RECIPIENT` variable in the protected release environment and rerun all four jobs. This override only applies to commits that already request private review.

## Verify a private handoff

1. Match the successful run to the repository, public tag and commit. Expect four `review-*` artifacts, each with one `packages.age`, retained for one day. Check the GitHub artifact digests. Keep each download in its own directory.
2. Decrypt each envelope with `age --decrypt` and the matching identity. Wait for a successful exit before using any bytes. Inspect the four ZIP inventories before extracting to an empty directory. Reject unexpected names, duplicates, paths, links and empty files. Compare the SHA-256 digests to the successful jobs. Never execute an unknown build to check its signature.
3. Expect two DMGs, two architecture-specific Mac updater archives, the Windows setup executable, an AppImage, a DEB, an RPM, the corresponding six updater signatures and `linux-appimage-libraries.txt`. Check both DMGs and their applications with Gatekeeper, Developer ID, stapler and the architecture checks in the workflow. Compare them with the applications in the updater archives.
4. From the reviewed source root, use the same verifier as the standard release job. It requires `minisign` on PATH. Run it with the actual repository and tag, e.g. for 1.0.0 below. A failed check blocks delivery.

```sh
GITHUB_REPOSITORY=Slymaster/masame GITHUB_REF_NAME=v1.0.0 \
  python3 -I scripts/updater_manifest.py verify dist-release
```

Check the six distinct package URLs and the legacy Linux AppImage alias in `latest.json`. Add any reviewed lesson pack. Generate `SHA256SUMS.txt` over all other files, sorted by name. Only use a draft with the same tag and revision. With the tag already present, `gh release create` accepts `--draft --verify-tag`. Check for an existing draft first to avoid duplicates. Re-download the draft assets and verify their sizes and digests. Confirm the release still has `draft: true`, no publication date and an unchanged public latest release.

The Windows installer currently lacks Authenticode. The updater signature does not replace an operating system signature. An update from the 0.9.0 DEB or RPM requires a manual installation of the corresponding format once.
