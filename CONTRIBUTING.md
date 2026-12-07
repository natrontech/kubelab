# Contributing

Thanks for helping. Three kinds of contribution are most welcome:

- **Exercise reports.** A check that fails on a right solution, or a task that is unclear. Open an [exercise issue](https://github.com/natrontech/kubelab/issues/new/choose) with the id from the URL (the part after `/app/learn/`).
- **Exercises.** New ones, or fixes to existing ones. The next section walks you through your first.
- **Code.** Bug fixes and features in the web app (`apps/web`, SvelteKit) or the lab plane (`services/lab`, Go). For a larger change, open an issue first so we can agree on the approach.

New here? Look at the [good first issues](https://github.com/natrontech/kubelab/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22).

## Set up

You need Docker, Go 1.26, Node 26 and pnpm.

```bash
make install
```

```bash
make demo
```

The app runs on http://localhost:5173. Sign in as `learner@example.test` with "Email me a code". The code arrives in Mailpit at http://localhost:58025. `make help` lists every target.

## Write your first exercise

An exercise teaches one skill. The learner gets a task, a terminal on their own VM, and checks that say what is still wrong.

1. **Pick a topic.** `make content-gaps` lists every CKA, CKAD and CKS competency with the number of exercises that cover it. A competency with one exercise is a good start. So is an open issue with the `content` label.
2. **Copy the reference exercise** into the module where yours belongs. Folder prefixes like `03-` set the order and are not part of the id.

   ```bash
   cp -r content/03-kubernetes-basics/03-deploy-and-scale/02-scale-deploy content/03-kubernetes-basics/03-deploy-and-scale/06-my-exercise
   ```

3. **Edit `task.yaml`.**
   - `params`: names and numbers drawn per learner, so no two learners get the same values.
   - `setup`: the starting state, as manifests or a script.
   - `checks`: CEL expressions over Kubernetes objects, files, HTTP responses or command output. Each check has a `fail` message that says what is wrong and how it differs from the goal.
   - `hints`: from a nudge to the full command in the last one.
   - `solution.run`: the commands that solve it.
4. **Write `README.md`**, the task as the learner sees it. Put the goal in the first sentence and link the one docs page the learner needs. Then **write `solution.md`**: why the solution works.
5. **Lint it.** This validates the format and renders the task for three seeds.

   ```bash
   make content-lint
   ```

6. **Prove it in a real environment.** With `make dev` running in another terminal, `content-test` runs your exercise for two seeds: after setup every check fails, after the solution every check passes.

   ```bash
   make content-test EX=kubernetes-basics/deploy-and-scale/my-exercise
   ```

7. **Open a pull request** with the `content-test` output as evidence.

A few rules keep exercises fair and stable:

- Check the outcome, never the command. Accept every valid solution.
- Setup does not give the solution away, and the first hint never holds the full command.
- Use pinned image tags and current API versions. Labs reach only the hosts on the egress allowlist (`deploy/egress/allowlist.txt`).
- Short sentences in plain English, addressed to the learner.

The full format is in [ADR 0005](docs/decisions/0005-content-framework.md) and in [`.claude/skills/exercise-authoring`](.claude/skills/exercise-authoring/SKILL.md).

## Pull requests

- Branch from `main` and open the pull request against `main`.
- Title it as a [conventional commit](https://www.conventionalcommits.org): `feat(content): ...`, `fix(web): ...`. Release notes are generated from them.
- Keep a pull request small and say how you tested it: test output or a screenshot. The template asks for it.
- `make check` must pass. For content changes, also run `make content-test EX=<exercise id>`.
- Never edit a committed migration. Generate a new one with `pnpm --filter web db:generate`.
- Sign your commits (`git commit -S`, see [GitHub's guide](https://docs.github.com/en/authentication/managing-commit-signature-verification/signing-commits)). GitHub blocks a pull request with unsigned commits.

## Code of conduct

Everyone taking part follows the [code of conduct](CODE_OF_CONDUCT.md).

## License

By contributing you agree that your code is licensed under the [Functional Source License 1.1](LICENSE.md) and your exercises under [CC BY-NC-SA 4.0](content/LICENSE), as described in [ADR 0017](docs/decisions/0017-license.md).
