# Quota GUI: preview packaging

This stages the locked npm package and its dependencies without installing them into a user profile. The Desktop
packaging step is opt-in and available only for the macOS Codeberth preview. It copies the stage into
`Contents/Resources/quota-gui` outside `app.asar`. A newly started bundled server discovers the package without
writing user configuration. An already-running shared server cannot receive this startup environment.

From the repository root, choose a **new** absolute staging directory:

```sh
node script/stage-quota-gui.mjs /absolute/path/to/new-quota-stage
```

In an isolated development worktree with an already built Desktop `out/` and matching CLI resources, package to a new
output directory (the regular `script/pack.ts` removes its output directories, so do not use it for this check):

```sh
cd packages/desktop
OPENCODE_CODEBERTH_PREVIEW=1 OPENCODE_QUOTA_GUI_STAGE=/absolute/path/to/new-quota-stage \
  ./node_modules/.bin/electron-builder --mac --arm64 --dir --publish never \
  --config electron-builder.config.ts -c.mac.identity=null \
  -c.directories.output=/absolute/path/to/new-desktop-output
```

Inspect the resulting `Codeberth.app/Contents/Resources/quota-gui`, including the two entrypoints, assets, worker,
dependencies, their license files and `THIRD-PARTY-NOTICES.txt`. The `npm ci` stage uses the lockfile, skips lifecycle
scripts, isolates npm configuration/cache, and needs registry access. Its `--legacy-peer-deps` deliberately does not
establish peer compatibility: this package declares `@opencode/plugin <2.5.0`.

Each installed dependency needs a license/notice file, or a specifically verified license text, before staging can
complete. npm verifies the package tarballs against the lockfile during installation. The peer SDK is supplied by the
OpenCode host runtime rather than installed into the stage; it is not a second copy of `@opencode/plugin`.
The actual packaged application, account behavior, localization, and adoption of an existing shared server still need verification.
Do not point the staging variable at a user installation or a directory containing user data.
