#!/usr/bin/env node
import { readFile } from 'node:fs/promises'
import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createClient, resolveToken } from './client'
import { deployStack } from './deploy'
import type { StackSpec } from './deploy'

const USAGE = `usage:
  railyard deploy <spec.json>   create or update the services of the spec
  railyard envs <project-id>    list the PR environments of a project

The token comes from RAILWAY_API_TOKEN (account or workspace) or RAILWAY_TOKEN (project).`

interface Io {
  env: Record<string, string | undefined>
  print: (line: string) => void
}

/** Run one CLI command. Returns the exit code. */
export async function run(args: string[], { env, print }: Io): Promise<number> {
  const [command, target] = args
  if ((command !== 'deploy' && command !== 'envs') || !target) {
    print(USAGE)
    return 1
  }
  // Read the token from `env`, so a test does not use the real environment.
  const { token, type } = resolveToken({}, env)
  const railway = createClient({
    token,
    tokenType: type,
    ...(env.RAILYARD_ENDPOINT && { endpoint: env.RAILYARD_ENDPOINT }),
  })

  if (command === 'envs') {
    for (const pr of await railway.prEnvironments(target))
      print(
        `${pr.name}  #${pr.pr.number ?? '?'}  ${pr.status ?? 'NO DEPLOY'}  ${pr.url ?? ''}`.trim(),
      )
    return 0
  }

  const spec = JSON.parse(await readFile(target, 'utf8')) as StackSpec
  for (const s of (await deployStack(railway, spec)).services) {
    const changes = s.changes.length ? s.changes.join(', ') : 'no change'
    print(`${s.name}  ${changes}${s.deploymentId ? `  deployment ${s.deploymentId}` : ''}`)
  }
  return 0
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  run(process.argv.slice(2), { env: process.env, print: line => console.log(line) }).then(
    code => process.exit(code),
    (error: Error) => {
      console.error(error.message)
      process.exit(1)
    },
  )
}
