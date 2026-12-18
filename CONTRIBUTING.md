# Contributing

Work on a short branch and open one pull request into `main`; the title is a Conventional Commit
(see AGENTS.md). [docs/development.md](docs/development.md) explains the setup, the code layout and
the pitfalls.

## Checks to run before pushing

CI runs the same commands, then builds, scans and (from `main`) publishes the container image. Node 26 and the PocketBase binary in `pb/`
(version from `ARG PB_VERSION` in the `Dockerfile`) are needed.

```bash
cd web && npm ci && npm run check && npm run lint && npm test && npm run build
```

```bash
node --test 'tests/*.test.mjs'
```

```bash
cd web && npm run e2e
```

```bash
docker build -t pinata:dev .
```

## Releasing

Merging to `main` publishes the `edge` and `sha-<commit>` images, which the lab follows, and refreshes the
draft release from the merged pull requests: it releases nothing. To publish a version, run the **Release Drafter** workflow by hand (Actions › Release Drafter ›
Run workflow; tick `dry-run` first to read what it would do). It publishes the draft and pushes its `v*`
tag, which builds the `X.Y.Z` and `latest` images. Until a first version is published, `latest` does not
exist and `compose.yaml` cannot pull it.
