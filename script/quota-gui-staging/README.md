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
Staging localizes the desktop GUI entry using `i18n/*.json`. The adapter checks the original bundle hash before
changing compiled labels and Solid templates. On a plugin upgrade, review those display sites and the locale
switch lifecycle before updating the hash. The standalone web dashboard stays intact. The server stage adds
OpenAI plan metadata, treats a null Console Go status as missing access, and clears stale cards on failure.

The desktop adapter keeps step details below the session plot. Check that the selected step survives pointer
exit, that Home/End and arrow keys update the same row, and that translated durations fit. For the other plots,
keep hover content below the summary. The model chart uses the actual bucket unit (hour or day) for its cost
label, including the accessible label, independently of the selected reporting period.

Codeberth Desktop uses the staged GUI for `opencode-quota-gui`, including when the service uses a configured
checkout. `packages/desktop/src/main/plugin/quota.ts` keeps the service options and includes both revisions in
the identity. The external GUI is never evaluated as a fallback. The service still selects its own data source
and respects explicit plugin and policy disables. The staged entry retains its RPC contract checks.

`QuotaIndicator` in `packages/app/src/session/header` renders the measured strip using the dashboard's visible
cards, slot numbers, percent mode and overflow count. The dashboard owns the observer, preview, history,
analytics, notifications and cache subscriptions. The local settings page is embedded in Subscriptions and
limits without changing its route or duplicating the settings editor. Other clients can use the original strip.
Do not point the staging variable at a user installation or a directory containing user data.
