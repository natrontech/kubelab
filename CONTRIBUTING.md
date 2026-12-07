# Contributing

Fixes to exercises, new exercises and bug reports are welcome. For larger changes, open an issue first so we can agree on the approach.

## Pull requests

- Branch from `main` and open the pull request against `main`.
- Use [conventional commits](https://www.conventionalcommits.org): `feat(content): ...`, `fix(web): ...`. Release notes are generated from them.
- Keep a pull request small and say how you tested it: test output or a screenshot.
- `make check` must pass. For content changes, also run `make content-test EX=<exercise id>`.
- Never edit a committed migration. Generate a new one with `pnpm --filter web db:generate`.

See the README for the local setup and the exercise format.

## Code of conduct

Everyone taking part follows the [code of conduct](CODE_OF_CONDUCT.md).

## License

By contributing you agree that your code is licensed under the [Functional Source License 1.1](LICENSE.md) and your exercises under [CC BY-NC-SA 4.0](content/LICENSE), as described in [ADR 0017](docs/decisions/0017-license.md).
