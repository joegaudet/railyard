# Railyard

Railyard (`@railyard-ts`) is an Ember Workbench tool for the [Railway](https://railway.com)
hosting platform. It has a typed client for the Railway public GraphQL API, `deployStack` (an
idempotent deploy of the services of a project from a typed spec), and a small `railyard` CLI.
Benchdog (ClickHouse and the OTel Collector) and Kiln (workers and PR environments) use it.

## The gate

Use Node 24. The default Node 22 of this machine stops ESLint.

```bash
volta run --node 24.11.1 pnpm install
volta run --node 24.11.1 pnpm gate
```

`pnpm gate` runs each check that CI runs, in the same order: format, build, lint, typecheck,
unit tests (Vitest and `node --test scripts/*.test.mjs`), guide tests (`docs-app`, headless
Chrome) and the site build (`pnpm site:gate`, as `pages.yml` builds it). CI runs `pnpm gate` and
nothing else. To start at one step, use `pnpm gate --from <step>`.

The packages:

- `@railyard-ts/core`: the client, `deployStack` and the CLI. It is the only public package.
- `@railyard-ts/test-support`: the Harnessed base harness of the guide tests. It is private.

The release kit (`scripts/release-kit/`, `release-kit.json`) and the footer kit
(`scripts/workbench-footer/`, `workbench-footer.json`) are copies. Do not edit a copy: change
the source in joegaudet.github.io, then copy the kit again.

## The Railway API

- Do not guess a field. `packages/core/tests/fixtures/railway.graphql` is the real schema, from
  an introspection of `https://backboard.railway.com/graphql/v2`. The fake server of the tests
  (`tests/fake-railway.ts`) refuses each query that is not valid against it.
- To update the schema, run an introspection query (no token is necessary), then print it with
  graphql `buildClientSchema` and `printSchema`.
- Tests make no live calls. Do not run a live call that creates a resource without the owner's
  agreement.
- Tokens: an account, workspace or OAuth token goes in `Authorization: Bearer`
  (`RAILWAY_API_TOKEN`). A project token goes in `Project-Access-Token` (`RAILWAY_TOKEN`). As
  in the Railway CLI, the client refuses both env vars at the same time.

## Rules

- Write the test first, and see it fail.
- Write all prose in ASD-STE100 Simplified Technical English.
- Before a change to the site (`docs/site/`) or the guide (`docs-app/`), read the brand rules:
  https://ember-workbench.dev/BRAND.md.
