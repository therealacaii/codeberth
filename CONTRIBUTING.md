# Contributing to Codeberth

**Для первого изменения:** [запуск и проверки](docs/build.md) · [карта кода](docs/architecture.md#map) · [задачи Codeberth](https://github.com/therealacaii/codeberth/issues). Ветки и PR для Codeberth начинайте от `main`.

Start from [therealacaii/codeberth `main`](https://github.com/therealacaii/codeberth/tree/main). Check `git remote -v` before creating your branch. For changes intended for the original OpenCode, follow [its contribution guide](https://github.com/anomalyco/opencode/blob/dev/CONTRIBUTING.md) and target its `dev` branch instead.

For a first contribution, pick a [Codeberth issue](https://github.com/therealacaii/codeberth/issues) or improve a page in the [documentation](docs/README.md#english). Discuss new features before implementation. For security issues use [private reporting](SECURITY.md).

## Adding Providers

New providers should rarely require OpenCode changes. Add the provider to [models.dev](https://github.com/anomalyco/models.dev) first.

## Development

See [Build and contribute](docs/build.md#english) for prerequisites, UI development without packaging and an isolated first launch. Use the Bun version in the root [package.json](package.json). Documentation-only changes need no install.

For the browser UI, run `bun dev serve --port 4096` and `bun run dev:web` in separate terminals after installing dependencies. For the terminal UI, run `bun dev .`. `bun run dev:live` connects to your installed service and real sessions.

### Packages

Use the [package map and task index](docs/architecture.en.md#map) to find the UI, desktop shell, plugins, API and runtime. The `@opencode/` package names are inherited from OpenCode.

### Verification

Run the [root checks and GUI lint](docs/build.md#tests). For UI changes update all 14 locales and check a narrow window. Run typechecks, and tests where defined, from the affected package rather than the repository root:

```bash
cd packages/core
bun run test
bun typecheck
```

Follow package-specific instructions in nearby `AGENTS.md` files. After changing the public Protocol or Server `HttpApi`, run `bun run generate` from `packages/client`; never edit generated client files directly.

Follow the repository [style guide](./AGENTS.md).

## Pull Requests

### Link Issues When Required

Bug fixes, chores, and tests must reference an existing issue. Documentation, refactor, and feature PRs are exempt from the linked-issue requirement. When required, use `Fixes #123` or `Closes #123` in the PR description.

Before implementing new functionality, open a feature request describing the problem, why it belongs in Codeberth, and your proposed approach if you have one. Wait for design approval before opening the implementation PR.

Target `therealacaii/codeberth:main`. Keep all six headings in the [PR template](.github/pull_request_template.md), including `Screenshots / recordings` (`N/A` for non-UI changes).

### Keep It Focused

- Keep PRs small and focused.
- Explain the problem and why the change fixes it.
- Check whether the functionality already exists.
- For UI changes, include before-and-after screenshots or video.
- For logic changes, explain what you tested and how a reviewer can verify it.

### Keep It Brief

Long, AI-generated PR descriptions and issues may be ignored. Write a short explanation in your own words. If the change cannot be explained briefly, the PR may be too large.

### Use Conventional Titles

Use `type(scope): summary`. Supported types are `feat`, `fix`, `docs`, `chore`, `refactor`, and `test`. The scope is optional.

Examples:

- `docs: update contributing guide`
- `fix(tui): restore scroll position`
- `feat(app): add workspace search`

## Issues

Use the [Codeberth issue forms](https://github.com/therealacaii/codeberth/issues/new/choose). Include your version, reproduction steps and expected result. For setup questions, start with the [user guide](docs/guide.en.md).
