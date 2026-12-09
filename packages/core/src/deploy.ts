import type { RailwayClient, ServiceSource, Variables } from './client'

export interface ServiceSpec {
  /** A Docker image, for example `clickhouse/clickhouse-server:25.3`. Set this or `repo`. */
  image?: string
  /** A GitHub repo, `owner/name`. Set this or `image`. */
  repo?: string
  /** The branch of `repo` that deploys. Without it, Railway uses the default branch. */
  branch?: string
  /** For a repo: `false` stops a deploy on each push to the branch. Not set: no change. */
  autoDeploy?: boolean
  /** Variables to set. Railyard does not delete a variable that is not in the spec. */
  variables?: Variables
  /** One volume, mounted at `mountPath`. */
  volume?: { mountPath: string }
  /** A public `*.up.railway.app` domain on `port`, and optionally a custom domain. */
  domain?: { port?: number; custom?: string }
}

export interface StackSpec {
  projectId: string
  environmentId: string
  /** The services, by name. Railyard finds an existing service by its name. */
  services: Record<string, ServiceSpec>
}

export type Change =
  | 'create'
  | 'source'
  | 'branch'
  | 'auto-deploy'
  | 'variables'
  | 'volume'
  | 'service domain'
  | 'custom domain'

/** These changes do not need a deploy. Each other change does. */
const NO_DEPLOY: Change[] = ['auto-deploy', 'service domain', 'custom domain']

export interface ServiceResult {
  name: string
  serviceId: string
  /** What this run changed. Empty when the service already matched the spec. */
  changes: Change[]
  /** The deployment that this run started, or null when nothing changed that needs a deploy. */
  deploymentId: string | null
  /** The custom domain, else the service domain, else null. */
  url: string | null
}

const sourceOf = (name: string, spec: ServiceSpec): ServiceSource => {
  if (spec.repo) return { repo: spec.repo, ...(spec.branch && { branch: spec.branch }) }
  if (spec.branch !== undefined || spec.autoDeploy !== undefined)
    throw new Error(`railyard: ${name}: branch and autoDeploy need a repo`)
  if (spec.image) return { image: spec.image }
  throw new Error(`railyard: ${name}: set image or repo`)
}

/**
 * Create or update the services of a stack, so that they match the spec. A second run with
 * the same spec changes nothing and starts no deploy. A changed service gets one deploy, after
 * all its changes: variable changes skip their own deploys.
 */
export async function deployStack(
  railway: RailwayClient,
  spec: StackSpec,
): Promise<{ services: ServiceResult[] }> {
  const { projectId, environmentId } = spec
  const sources = Object.entries(spec.services).map(
    ([name, service]) => [name, service, sourceOf(name, service)] as const,
  )
  const existing = new Map((await railway.project(projectId)).services.map(s => [s.name, s.id]))
  const volumes = await railway.volumes(environmentId)
  const results: ServiceResult[] = []

  for (const [name, service, source] of sources) {
    const changes: Change[] = []
    let serviceId = existing.get(name)
    const scope = () => ({ projectId, environmentId, serviceId: serviceId! })

    if (!serviceId) {
      serviceId = (
        await railway.createService({
          projectId,
          environmentId,
          name,
          source,
          ...(service.variables && { variables: service.variables }),
        })
      ).id
      changes.push('create')
    } else {
      const current = await railway.serviceSource(serviceId, environmentId)
      if (
        current?.image !== ('image' in source ? source.image : null) ||
        current?.repo !== ('repo' in source ? source.repo : null)
      ) {
        await railway.updateServiceSource(serviceId, environmentId, source)
        changes.push('source')
      } else if ('repo' in source && source.branch) {
        const triggers = await railway.deploymentTriggers(scope())
        const trigger = triggers.find(t => t.repository === source.repo) ?? triggers[0]
        if (!trigger) {
          // A repo service with no trigger: connect it again, with the branch.
          await railway.updateServiceSource(serviceId, environmentId, source)
          changes.push('branch')
        } else if (trigger.branch !== source.branch) {
          await railway.updateDeploymentTriggerBranch(trigger.id, source.branch)
          changes.push('branch')
        }
      }
      if (service.variables) {
        const now = await railway.variables(scope())
        const changed = Object.fromEntries(
          Object.entries(service.variables).filter(([key, value]) => now[key] !== value),
        )
        if (Object.keys(changed).length) {
          await railway.upsertVariables({ ...scope(), variables: changed, skipDeploys: true })
          changes.push('variables')
        }
      }
    }

    if (service.autoDeploy !== undefined) {
      if ((await railway.autoDeploy(scope())) !== service.autoDeploy) {
        await railway.setAutoDeploy({ ...scope(), enabled: service.autoDeploy })
        changes.push('auto-deploy')
      }
    }

    const mountPath = service.volume?.mountPath
    if (mountPath && !volumes.some(v => v.serviceId === serviceId && v.mountPath === mountPath)) {
      await railway.createVolume({ ...scope(), mountPath })
      changes.push('volume')
    }

    let url: string | null = null
    if (service.domain) {
      const domains = await railway.domains(scope())
      let generated = domains.serviceDomains[0]?.domain
      if (!generated) {
        generated = (
          await railway.createServiceDomain({
            environmentId,
            serviceId,
            ...(service.domain.port && { targetPort: service.domain.port }),
          })
        ).domain
        changes.push('service domain')
      }
      const custom = service.domain.custom
      if (custom && !domains.customDomains.some(d => d.domain === custom)) {
        await railway.createCustomDomain({
          ...scope(),
          domain: custom,
          ...(service.domain.port && { targetPort: service.domain.port }),
        })
        changes.push('custom domain')
      }
      url = `https://${custom ?? generated}`
    }

    const deploy = changes.some(c => !NO_DEPLOY.includes(c))
    results.push({
      name,
      serviceId,
      changes,
      deploymentId: deploy ? await railway.deploy(serviceId, environmentId) : null,
      url,
    })
  }
  return { services: results }
}
