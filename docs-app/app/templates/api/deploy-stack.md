# deployStack

`deployStack(railway, spec)` makes the services of a project match the spec.

```ts
import { createClient, deployStack } from '@railyard-ts/core'

const result = await deployStack(createClient(), {
  projectId: 'your-project-id',
  environmentId: 'your-environment-id',
  services: {
    clickhouse: {
      image: 'clickhouse/clickhouse-server:25.3',
      variables: { CLICKHOUSE_DB: 'benchdog' },
      volume: { mountPath: '/var/lib/clickhouse' },
    },
    collector: {
      image: 'otel/opentelemetry-collector-contrib:0.120.0',
      domain: { port: 4318, custom: 'otel.example.com' },
    },
  },
})
```

## What it does

For each service of the spec, `deployStack`:

1. Finds the service by its name, or creates it with its image or repo and its variables.
2. Updates the image or the repo when it changed.
3. Sets each variable that changed. These changes do not start a deploy each.
4. Creates the volume when the service has no volume at `mountPath`.
5. Creates a `*.up.railway.app` domain and the custom domain when they are missing.
6. Deploys the service one time, if step 1 to 4 changed it.

A second run with the same spec changes nothing and starts no deploy.

## A repo on a branch

A repo service can name the branch that deploys, and it can stop the deploy on each push:

```ts
collector: { repo: 'joegaudet/benchdog', branch: 'release', autoDeploy: false }
```

A change of `branch` moves the deploy trigger of the environment, then deploys one time. A
change of `autoDeploy` does not deploy.

## What it does not do

`deployStack` does not delete a service, a variable or a volume that is not in the spec.

## The result

Each service of the result has its `serviceId`, the `changes` of this run, the `deploymentId`
of the deploy that this run started (or `null`), and its `url`.
