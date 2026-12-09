# Railyard

A typed client and deploy helpers for the [Railway](https://railway.com) hosting platform.

Railyard is on the bench of the [Ember Workbench](https://ember-workbench.dev/). It is not
released yet.

| Package                               | What it does                                       |
| ------------------------------------- | -------------------------------------------------- |
| [`@railyard-ts/core`](packages/core/) | The Railway API client, `deployStack` and the CLI. |

## Deploy a stack

```ts
import { createClient, deployStack } from '@railyard-ts/core'

const railway = createClient() // reads RAILWAY_API_TOKEN or RAILWAY_TOKEN

await deployStack(railway, {
  projectId: '…',
  environmentId: '…',
  services: {
    clickhouse: {
      image: 'clickhouse/clickhouse-server:25.3',
      variables: { CLICKHOUSE_DB: 'benchdog' },
      volume: { mountPath: '/var/lib/clickhouse' },
    },
    collector: {
      image: 'otel/opentelemetry-collector-contrib:0.120.0',
      domain: { port: 4318 },
    },
  },
})
```

A second run with the same spec changes nothing. See [`packages/core`](packages/core/) for the
full API and the CLI.

## Develop

See [CLAUDE.md](CLAUDE.md) for the gate.

## License

MIT
