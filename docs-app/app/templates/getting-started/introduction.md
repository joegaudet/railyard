# Introduction

**Status: on the bench.** Railyard is not released yet. The API can change before 1.0.

Railyard is the Ember Workbench tool for the [Railway](https://railway.com) hosting platform.
It has three parts:

- A typed client for the Railway public GraphQL API.
- `deployStack`: it makes the services of a project match a typed spec. A second run with the
  same spec changes nothing.
- The `railyard` CLI, with two commands: `deploy` and `envs`.

Benchdog uses Railyard to deploy ClickHouse and the OpenTelemetry Collector. Kiln uses it for
workers and for PR environments.

## Install

```sh
pnpm add @railyard-ts/core
```

## The token

Railyard reads a token from one of these places, in this order:

1. The `token` option of `createClient`.
2. `RAILWAY_API_TOKEN`: an account or workspace token.
3. `RAILWAY_TOKEN`: a project token. It can see one environment of one project only.

Set only one of the two env vars. If both are set, Railyard throws an error.

## Where to start

- To call the API, see [The client](../api/client.md).
- To deploy a set of services, see [deployStack](../api/deploy-stack.md).
