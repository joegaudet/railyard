# The CLI

The `railyard` CLI has two commands.

```sh
railyard deploy stack.json
railyard envs your-project-id
```

- `deploy <spec.json>` runs `deployStack` with the spec in the file. It prints the changes of
  each service.
- `envs <project-id>` prints each PR environment: its name, its PR number, its status and its URL.

The CLI reads the token from `RAILWAY_API_TOKEN` or `RAILWAY_TOKEN`.
