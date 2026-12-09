# PR environments

Railway can make an environment for each pull request. `prEnvironments(projectId)` lists them.

```ts
for (const env of await railway.prEnvironments('your-project-id')) {
  console.log(env.pr.number, env.status, env.url)
}
```

Each item has:

- `pr`: the PR `number`, `repo`, `title` and `branch`.
- `status`: the status of the first service that is not `SUCCESS`, else `SUCCESS`. It is `null`
  when no service has a deploy.
- `url`: the first public URL of the environment, or `null`.
- `services`: each service, with its latest deployment, its status and its URL.

To turn on PR environments, open the project settings in Railway, then the Environments tab.
