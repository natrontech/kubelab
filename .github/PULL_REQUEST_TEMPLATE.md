<!-- Title as a conventional commit: feat(content): ..., fix(web): ... -->

## What and why

<!-- One or two sentences. Link the issue: Closes #123 -->

## Evidence

<!-- How you know it works: test output, a screenshot, or `make content-test EX=<id>` for an exercise. -->

## Checklist

- [ ] `make check` passes
- [ ] For an exercise: `make content-test EX=<id>` fails after setup and passes after the solution
- [ ] No committed migration edited (new ones come from `pnpm --filter web db:generate`)
- [ ] Nothing internal: no secrets, customer data or internal hostnames
