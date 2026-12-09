# @railyard-ts/core

A typed client for the [Railway](https://railway.com) public GraphQL API, `deployStack`, and the
`railyard` CLI. Part of the [Ember Workbench](https://ember-workbench.dev/).

Status: on the bench. The API can change before 1.0.

## The token

`createClient()` uses the first of these:

1. The `token` option. Its type is `tokenType`: `account` (the default) or `project`.
2. `RAILWAY_API_TOKEN`: an account or workspace token. It goes in `Authorization: Bearer`.
3. `RAILWAY_TOKEN`: a project token. It goes in `Project-Access-Token`.

If both env vars are set, the client throws an error, as the Railway CLI does.

## The client

| Area         | Methods                                                                             |
| ------------ | ----------------------------------------------------------------------------------- |
| Projects     | `projects`, `project`, `createProject`                                              |
| Environments | `environments`, `prEnvironments`, `createEnvironment`, `deleteEnvironment`          |
| Services     | `createService`, `serviceSource`, `updateServiceSource`, `deploy`                   |
| Variables    | `variables`, `upsertVariables`                                                      |
| Volumes      | `volumes`, `createVolume`                                                           |
| Domains      | `domains`, `createServiceDomain`, `createCustomDomain`                              |
| Deployments  | `deployment`, `deployments`, `deploymentLogs`                                       |
| Buckets      | `buckets`, `createBucket`                                                           |
| Other        | `request(query, variables)`: send any GraphQL operation. Errors are `RailwayError`. |

`prEnvironments(projectId)` gives each PR environment with its PR number, repo, title and
branch, the status of its latest deploys, and its public URL.

## deployStack

`deployStack(railway, spec)` makes the services of a project match the spec. It finds each
service by its name. It creates a missing service, volume or domain, and it updates a changed
image, repo or variable. Then it deploys each changed service one time. A second run with the
same spec changes nothing and starts no deploy.

A repo service can set `branch`, the branch that deploys. On a new service, Railyard sends it
in `ServiceCreateInput.branch`. On an existing service, it moves the deploy trigger of the
environment with `deploymentTriggerUpdate`. `autoDeploy: false` stops a deploy on each push to
that branch (`serviceInstanceAutoDeployUpdate`).

`deployStack` does not delete a service, a variable or a volume that is not in the spec.

## The CLI

```sh
railyard deploy stack.json   # the spec of deployStack, as JSON
railyard envs <project-id>   # the PR environments, with their status and URL
```
