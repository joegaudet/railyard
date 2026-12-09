# The client

`createClient` returns a client of the Railway public API.

```ts
import { createClient } from '@railyard-ts/core'

const railway = createClient()
const projects = await railway.projects()
```

## The options

| Option      | Default                                    | What it does            |
| ----------- | ------------------------------------------ | ----------------------- |
| `token`     | `RAILWAY_API_TOKEN`, then `RAILWAY_TOKEN`  | The token.              |
| `tokenType` | `account`                                  | `account` or `project`. |
| `endpoint`  | `https://backboard.railway.com/graphql/v2` | The GraphQL endpoint.   |

## The methods

| Area         | Methods                                                                    |
| ------------ | -------------------------------------------------------------------------- |
| Projects     | `projects`, `project`, `createProject`                                     |
| Environments | `environments`, `prEnvironments`, `createEnvironment`, `deleteEnvironment` |
| Services     | `createService`, `serviceSource`, `updateServiceSource`, `deploy`          |
| Variables    | `variables`, `upsertVariables`                                             |
| Volumes      | `volumes`, `createVolume`                                                  |
| Domains      | `domains`, `createServiceDomain`, `createCustomDomain`                     |
| Deployments  | `deployment`, `deployments`, `deploymentLogs`                              |
| Buckets      | `buckets`, `createBucket`                                                  |

A list method gives the first 100 items.

## Errors

When the API returns GraphQL errors, the client throws a `RailwayError`. Its `errors` property
has each error of the response.

## Other operations

`request(query, variables)` sends a GraphQL operation that the client does not have a method
for, and returns its data.
