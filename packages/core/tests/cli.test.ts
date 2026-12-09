import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { run } from '../src/cli.ts'
import { edges, fakeRailway } from './fake-railway.ts'

let server: Awaited<ReturnType<typeof fakeRailway>> | undefined
afterEach(async () => {
  await server?.close()
  server = undefined
})

/** Run the CLI and keep what it prints. */
async function cli(args: string[], env: Record<string, string>) {
  const lines: string[] = []
  const code = await run(args, { env, print: line => lines.push(line) })
  return { code, out: lines.join('\n') }
}

describe('the railyard CLI', () => {
  it('prints the usage and fails with no command', async () => {
    const { code, out } = await cli([], {})
    expect(code).toBe(1)
    expect(out).toMatch(/railyard deploy <spec.json>/)
    expect(out).toMatch(/railyard envs <project-id>/)
  })

  it('lists the PR environments of a project', async () => {
    server = await fakeRailway({
      environments: () =>
        edges([
          {
            id: 'e9',
            name: 'pr-12',
            meta: { prNumber: 12, prRepo: 'joegaudet/kiln', prTitle: 'Add X', branch: 'feat/x' },
            serviceInstances: edges([
              {
                serviceId: 's1',
                serviceName: 'web',
                latestDeployment: { id: 'd1', status: 'SUCCESS' },
                domains: {
                  serviceDomains: [{ domain: 'web-pr-12.up.railway.app' }],
                  customDomains: [],
                },
              },
            ]),
          },
        ]),
    })
    const { code, out } = await cli(['envs', 'p1'], {
      RAILWAY_API_TOKEN: 't',
      RAILYARD_ENDPOINT: server.endpoint,
    })
    expect(code).toBe(0)
    expect(out).toBe('pr-12  #12  SUCCESS  https://web-pr-12.up.railway.app')
  })

  it('deploys a stack from a JSON spec', async () => {
    server = await fakeRailway({
      project: () => ({
        id: 'p1',
        name: 'bench',
        environments: edges([]),
        services: edges([{ id: 's1', name: 'web' }]),
      }),
      environment: () => ({ volumeInstances: edges([]) }),
      serviceInstance: () => ({ source: { image: 'nginx:1', repo: null } }),
    })
    const dir = mkdtempSync(join(tmpdir(), 'railyard-'))
    const file = join(dir, 'stack.json')
    writeFileSync(
      file,
      JSON.stringify({
        projectId: 'p1',
        environmentId: 'e1',
        services: { web: { image: 'nginx:1' } },
      }),
    )
    const { code, out } = await cli(['deploy', file], {
      RAILWAY_API_TOKEN: 't',
      RAILYARD_ENDPOINT: server.endpoint,
    })
    expect(code).toBe(0)
    expect(out).toBe('web  no change')
  })
})
