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
