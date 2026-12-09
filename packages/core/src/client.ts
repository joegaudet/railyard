/** The Railway public GraphQL API. */
export const RAILWAY_ENDPOINT = 'https://backboard.railway.com/graphql/v2'

/**
 * An account, workspace or OAuth token goes in `Authorization: Bearer`. A project token goes in
 * `Project-Access-Token`, and it can see one environment of one project only.
 */
export type TokenType = 'account' | 'project'

export interface ClientOptions {
  /** The token. If it is not set, the client reads `RAILWAY_API_TOKEN` or `RAILWAY_TOKEN`. */
  token?: string
  /** The type of `token`. The default is `account`. */
  tokenType?: TokenType
  /** The GraphQL endpoint. The default is the Railway public API. */
  endpoint?: string
}

/** The token of the options, else `RAILWAY_API_TOKEN` (account), else `RAILWAY_TOKEN` (project). */
export function resolveToken(
  options: ClientOptions,
  env: Record<string, string | undefined> = process.env,
): { token: string; type: TokenType } {
  if (options.token) return { token: options.token, type: options.tokenType ?? 'account' }
  const { RAILWAY_API_TOKEN: account, RAILWAY_TOKEN: project } = env
  if (account && project)
    throw new Error('railyard: set only one of RAILWAY_API_TOKEN and RAILWAY_TOKEN')
  if (account) return { token: account, type: 'account' }
  if (project) return { token: project, type: 'project' }
  throw new Error('railyard: no token. Set RAILWAY_API_TOKEN, RAILWAY_TOKEN or the token option')
}

/** The API returned GraphQL errors, or an HTTP error. */
export class RailwayError extends Error {
  constructor(
    message: string,
    readonly errors: readonly { message: string }[] = [],
  ) {
    super(message)
    this.name = 'RailwayError'
  }
}

/** The values of `DeploymentStatus` in the Railway schema. */
export type DeploymentStatus =
  | 'BUILDING'
  | 'CRASHED'
  | 'DEPLOYING'
  | 'FAILED'
  | 'INITIALIZING'
  | 'NEEDS_APPROVAL'
  | 'QUEUED'
  | 'REMOVED'
  | 'REMOVING'
  | 'SKIPPED'
  | 'SLEEPING'
  | 'SUCCESS'
  | 'WAITING'

/**
 * An image (`clickhouse/clickhouse-server:25.3`) or a GitHub repo (`owner/name`). A repo can
 * name the branch that deploys. Without `branch`, Railway uses the default branch of the repo.
 */
export type ServiceSource = { image: string } | { repo: string; branch?: string }
export type Variables = Record<string, string>

export interface Named {
  id: string
  name: string
}
export interface Environment extends Named {
  isEphemeral: boolean
}
export interface Project extends Named {
  environments: Environment[]
  services: Named[]
}

export interface PrEnvironment extends Named {
  pr: { number: number | null; repo: string | null; title: string | null; branch: string | null }
  /** The status of the first service that is not `SUCCESS`, else `SUCCESS`. Null with no deploy. */
  status: DeploymentStatus | null
  /** The first public URL of the environment, or null. */
  url: string | null
  services: {
    serviceId: string
    name: string
    deploymentId: string | null
    status: DeploymentStatus | null
    url: string | null
  }[]
}

export interface Deployment {
  id: string
  status: DeploymentStatus
  url: string | null
  staticUrl: string | null
  projectId: string
  serviceId: string | null
  environmentId: string
  /** The page of the deployment, and its logs, in the Railway dashboard. */
  logsUrl: string
}

export interface LogLine {
  timestamp: string
  message: string
  severity: string | null
}

export interface Domains {
  serviceDomains: { id: string; domain: string }[]
  customDomains: { id: string; domain: string }[]
}

export interface VolumeInstance {
  id: string
  mountPath: string
  serviceId: string | null
  volumeId: string
}

/** A list query: one page of 100. shortcut: no pagination past 100 items; add it when a project has more. */
const PAGE = 100

const nodes = <T>(connection: { edges: { node: T }[] }) => connection.edges.map(edge => edge.node)

const https = (domain: string | null | undefined) => (domain ? `https://${domain}` : null)

/**
 * The dashboard page of a deployment. shortcut: the format is the URL of the Railway dashboard,
 * which the API docs do not specify; update it if Railway changes its dashboard routes.
 */
export function dashboardUrl(d: {
  id: string
  projectId: string
  serviceId: string | null
  environmentId: string
}): string {
  const service = d.serviceId ? `/service/${d.serviceId}` : ''
  return `https://railway.com/project/${d.projectId}${service}?environmentId=${d.environmentId}&id=${d.id}`
}

/** A client of the Railway public API. */
export function createClient(options: ClientOptions = {}) {
  const { token, type } = resolveToken(options)
  const endpoint = options.endpoint ?? RAILWAY_ENDPOINT
  const auth: Record<string, string> =
    type === 'project' ? { 'Project-Access-Token': token } : { Authorization: `Bearer ${token}` }

  /** Send one GraphQL operation and return its data. */
  async function request<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...auth },
      body: JSON.stringify({ query, variables }),
    })
    const body = (await response.json().catch(() => ({}))) as {
      data?: T
      errors?: { message: string }[]
    }
    if (body.errors?.length)
      throw new RailwayError(body.errors.map(e => e.message).join('; '), body.errors)
    if (!response.ok || !body.data)
      throw new RailwayError(`railway: HTTP ${response.status} ${response.statusText}`)
    return body.data
  }

  return {
    request,

    async projects(): Promise<Named[]> {
      const data = await request<{ projects: { edges: { node: Named }[] } }>(
        `query($first: Int) { projects(first: $first) { edges { node { id name } } } }`,
        { first: PAGE },
      )
      return nodes(data.projects)
    },

    async project(id: string): Promise<Project> {
      const data = await request<{
        project: Named & {
          environments: { edges: { node: Environment }[] }
          services: { edges: { node: Named }[] }
        }
      }>(
        `query($id: String!, $first: Int) { project(id: $id) { id name
          environments(first: $first) { edges { node { id name isEphemeral } } }
          services(first: $first) { edges { node { id name } } } } }`,
        { id, first: PAGE },
      )
      const { environments, services, ...rest } = data.project
      return { ...rest, environments: nodes(environments), services: nodes(services) }
    },

    async createProject(input: { name: string; workspaceId?: string; prDeploys?: boolean }) {
      const data = await request<{ projectCreate: Named }>(
        `mutation($input: ProjectCreateInput!) { projectCreate(input: $input) { id name } }`,
        { input },
      )
      return data.projectCreate
    },

    async environments(projectId: string, filter: { ephemeral?: boolean } = {}) {
      const data = await request<{ environments: { edges: { node: Environment }[] } }>(
        `query($projectId: String!, $isEphemeral: Boolean, $first: Int) {
          environments(projectId: $projectId, isEphemeral: $isEphemeral, first: $first) {
            edges { node { id name isEphemeral } } } }`,
        { projectId, isEphemeral: filter.ephemeral, first: PAGE },
      )
      return nodes(data.environments)
    },

    /** The PR environments of a project, each with its PR, its status and its URL. */
    async prEnvironments(projectId: string): Promise<PrEnvironment[]> {
      type Instance = {
        serviceId: string
        serviceName: string
        latestDeployment: { id: string; status: DeploymentStatus } | null
        domains: { serviceDomains: { domain: string }[]; customDomains: { domain: string }[] }
      }
      type Node = Named & {
        meta: {
          prNumber: number | null
          prRepo: string | null
          prTitle: string | null
          branch: string | null
        } | null
        serviceInstances: { edges: { node: Instance }[] }
      }
      const data = await request<{ environments: { edges: { node: Node }[] } }>(
        `query($projectId: String!, $first: Int) {
          environments(projectId: $projectId, isEphemeral: true, first: $first) { edges { node {
            id name meta { prNumber prRepo prTitle branch }
            serviceInstances(first: $first) { edges { node {
              serviceId serviceName latestDeployment { id status }
              domains { serviceDomains { domain } customDomains { domain } } } } } } } } }`,
        { projectId, first: PAGE },
      )
      return nodes(data.environments).map(env => {
        const services = nodes(env.serviceInstances).map(i => ({
          serviceId: i.serviceId,
          name: i.serviceName,
          deploymentId: i.latestDeployment?.id ?? null,
          status: i.latestDeployment?.status ?? null,
          url: https((i.domains.customDomains[0] ?? i.domains.serviceDomains[0])?.domain),
        }))
        const statuses = services.map(s => s.status).filter(s => s !== null)
        return {
          id: env.id,
          name: env.name,
          pr: {
            number: env.meta?.prNumber ?? null,
            repo: env.meta?.prRepo ?? null,
            title: env.meta?.prTitle ?? null,
            branch: env.meta?.branch ?? null,
          },
          status: statuses.find(s => s !== 'SUCCESS') ?? statuses[0] ?? null,
          url: services.find(s => s.url)?.url ?? null,
          services,
        }
      })
    },

    async createEnvironment(input: {
      projectId: string
      name: string
      sourceEnvironmentId?: string
      ephemeral?: boolean
    }) {
      const data = await request<{ environmentCreate: Environment }>(
        `mutation($input: EnvironmentCreateInput!) {
          environmentCreate(input: $input) { id name isEphemeral } }`,
        { input },
      )
      return data.environmentCreate
    },

    async deleteEnvironment(id: string): Promise<boolean> {
      const data = await request<{ environmentDelete: boolean }>(
        `mutation($id: String!) { environmentDelete(id: $id) }`,
        { id },
      )
      return data.environmentDelete
    },

    async createService(input: {
      projectId: string
      environmentId: string
      name: string
      source?: ServiceSource
      variables?: Variables
    }): Promise<Named> {
      // ServiceSourceInput has no branch: the branch is a field of ServiceCreateInput.
      const { source, ...rest } = input
      const { branch, ...plain } = (source ?? {}) as { branch?: string }
      const data = await request<{ serviceCreate: Named }>(
        `mutation($input: ServiceCreateInput!) { serviceCreate(input: $input) { id name } }`,
        { input: { ...rest, ...(source && { source: plain }), ...(branch && { branch }) } },
      )
      return data.serviceCreate
    },

    /** The source of a service in one environment: its image or its repo. */
    async serviceSource(serviceId: string, environmentId: string) {
      const data = await request<{
        serviceInstance: { source: { image: string | null; repo: string | null } | null }
      }>(
        `query($serviceId: String!, $environmentId: String!) {
          serviceInstance(serviceId: $serviceId, environmentId: $environmentId) {
            source { image repo } } }`,
        { serviceId, environmentId },
      )
      return data.serviceInstance.source
    },

    /**
     * Change the source of a service. This does not deploy: call `deploy`. A repo goes through
     * `serviceConnect`, because only its input has a `branch`. An image goes through
     * `serviceInstanceUpdate`, in this environment only.
     */
    async updateServiceSource(serviceId: string, environmentId: string, source: ServiceSource) {
      if ('repo' in source) {
        await request(
          `mutation($id: String!, $input: ServiceConnectInput!) {
            serviceConnect(id: $id, input: $input) { id } }`,
          { id: serviceId, input: source },
        )
        return true
      }
      const data = await request<{ serviceInstanceUpdate: boolean }>(
        `mutation($serviceId: String!, $environmentId: String, $input: ServiceInstanceUpdateInput!) {
          serviceInstanceUpdate(serviceId: $serviceId, environmentId: $environmentId, input: $input) }`,
        { serviceId, environmentId, input: { source } },
      )
      return data.serviceInstanceUpdate
    },

    /** The deploy triggers of a service in one environment: the repo and branch that deploy. */
    async deploymentTriggers(scope: {
      projectId: string
      environmentId: string
      serviceId: string
    }): Promise<{ id: string; repository: string; branch: string }[]> {
      const data = await request<{
        deploymentTriggers: {
          edges: { node: { id: string; repository: string; branch: string } }[]
        }
      }>(
        `query($projectId: String!, $environmentId: String!, $serviceId: String!, $first: Int) {
          deploymentTriggers(projectId: $projectId, environmentId: $environmentId,
            serviceId: $serviceId, first: $first) { edges { node { id repository branch } } } }`,
        { ...scope, first: PAGE },
      )
      return nodes(data.deploymentTriggers)
    },

    /** Move a deploy trigger to another branch. */
    async updateDeploymentTriggerBranch(id: string, branch: string) {
      await request(
        `mutation($id: String!, $input: DeploymentTriggerUpdateInput!) {
          deploymentTriggerUpdate(id: $id, input: $input) { id } }`,
        { id, input: { branch } },
      )
    },

    /** Is a deploy on each push to the branch on? */
    async autoDeploy(scope: { projectId: string; environmentId: string; serviceId: string }) {
      const data = await request<{ serviceInstanceAutoDeployStatus: { enabled: boolean } }>(
        `query($projectId: String!, $environmentId: String!, $serviceId: String!) {
          serviceInstanceAutoDeployStatus(projectId: $projectId, environmentId: $environmentId,
            serviceId: $serviceId) { enabled } }`,
        scope,
      )
      return data.serviceInstanceAutoDeployStatus.enabled
    },

    async setAutoDeploy(scope: {
      projectId: string
      environmentId: string
      serviceId: string
      enabled: boolean
    }) {
      const data = await request<{ serviceInstanceAutoDeployUpdate: { enabled: boolean } }>(
        `mutation($input: ServiceInstanceAutoDeployUpdateInput!) {
          serviceInstanceAutoDeployUpdate(input: $input) { enabled } }`,
        { input: scope },
      )
      return data.serviceInstanceAutoDeployUpdate.enabled
    },

    /** The variables of a service in one environment, without the values that Railway adds. */
    async variables(scope: { projectId: string; environmentId: string; serviceId: string }) {
      const data = await request<{ variables: Variables }>(
        `query($projectId: String!, $environmentId: String!, $serviceId: String) {
          variables(projectId: $projectId, environmentId: $environmentId, serviceId: $serviceId, unrendered: true) }`,
        scope,
      )
      return data.variables
    },

    /** Set variables of a service. With `skipDeploys`, the change does not start a deploy. */
    async upsertVariables(input: {
      projectId: string
      environmentId: string
      serviceId: string
      variables: Variables
      skipDeploys?: boolean
    }) {
      const data = await request<{ variableCollectionUpsert: boolean }>(
        `mutation($input: VariableCollectionUpsertInput!) { variableCollectionUpsert(input: $input) }`,
        { input },
      )
      return data.variableCollectionUpsert
    },

    /** The volumes of an environment. */
    async volumes(environmentId: string): Promise<VolumeInstance[]> {
      const data = await request<{
        environment: { volumeInstances: { edges: { node: VolumeInstance }[] } }
      }>(
        `query($id: String!, $first: Int) { environment(id: $id) {
          volumeInstances(first: $first) { edges { node { id mountPath serviceId volumeId } } } } }`,
        { id: environmentId, first: PAGE },
      )
      return nodes(data.environment.volumeInstances)
    },

    async createVolume(input: {
      projectId: string
      environmentId: string
      serviceId: string
      mountPath: string
    }): Promise<Named> {
      const data = await request<{ volumeCreate: Named }>(
        `mutation($input: VolumeCreateInput!) { volumeCreate(input: $input) { id name } }`,
        { input },
      )
      return data.volumeCreate
    },

    async domains(scope: {
      projectId: string
      environmentId: string
      serviceId: string
    }): Promise<Domains> {
      const data = await request<{ domains: Domains }>(
        `query($projectId: String!, $environmentId: String!, $serviceId: String!) {
          domains(projectId: $projectId, environmentId: $environmentId, serviceId: $serviceId) {
            serviceDomains { id domain } customDomains { id domain } } }`,
        scope,
      )
      return data.domains
    },

    /** A `*.up.railway.app` domain for a service. */
    async createServiceDomain(input: {
      environmentId: string
      serviceId: string
      targetPort?: number
    }) {
      const data = await request<{ serviceDomainCreate: { id: string; domain: string } }>(
        `mutation($input: ServiceDomainCreateInput!) {
          serviceDomainCreate(input: $input) { id domain } }`,
        { input },
      )
      return data.serviceDomainCreate
    },

    async createCustomDomain(input: {
      projectId: string
      environmentId: string
      serviceId: string
      domain: string
      targetPort?: number
    }) {
      const data = await request<{ customDomainCreate: { id: string; domain: string } }>(
        `mutation($input: CustomDomainCreateInput!) {
          customDomainCreate(input: $input) { id domain } }`,
        { input },
      )
      return data.customDomainCreate
    },

    /** Deploy the latest source of a service. Returns the ID of the new deployment. */
    async deploy(serviceId: string, environmentId: string): Promise<string> {
      const data = await request<{ serviceInstanceDeployV2: string }>(
        `mutation($serviceId: String!, $environmentId: String!) {
          serviceInstanceDeployV2(serviceId: $serviceId, environmentId: $environmentId) }`,
        { serviceId, environmentId },
      )
      return data.serviceInstanceDeployV2
    },

    async deployment(id: string): Promise<Deployment> {
      const data = await request<{ deployment: Omit<Deployment, 'logsUrl'> }>(
        `query($id: String!) { deployment(id: $id) {
          id status url staticUrl projectId serviceId environmentId } }`,
        { id },
      )
      return { ...data.deployment, logsUrl: dashboardUrl(data.deployment) }
    },

    async deployments(filter: { projectId?: string; environmentId?: string; serviceId?: string }) {
      const data = await request<{
        deployments: { edges: { node: Omit<Deployment, 'logsUrl'> }[] }
      }>(
        `query($input: DeploymentListInput!, $first: Int) { deployments(input: $input, first: $first) {
          edges { node { id status url staticUrl projectId serviceId environmentId } } } }`,
        { input: filter, first: PAGE },
      )
      return nodes(data.deployments).map(d => ({ ...d, logsUrl: dashboardUrl(d) }))
    },

    async deploymentLogs(deploymentId: string, options: { limit?: number } = {}) {
      const data = await request<{ deploymentLogs: LogLine[] }>(
        `query($deploymentId: String!, $limit: Int) {
          deploymentLogs(deploymentId: $deploymentId, limit: $limit) { timestamp message severity } }`,
        { deploymentId, limit: options.limit },
      )
      return data.deploymentLogs
    },

    async buckets(projectId: string): Promise<Named[]> {
      const data = await request<{ project: { buckets: { edges: { node: Named }[] } } }>(
        `query($id: String!, $first: Int) { project(id: $id) {
          buckets(first: $first) { edges { node { id name } } } } }`,
        { id: projectId, first: PAGE },
      )
      return nodes(data.project.buckets)
    },

    async createBucket(input: {
      projectId: string
      environmentId: string
      name: string
    }): Promise<Named> {
      const data = await request<{ bucketCreate: Named }>(
        `mutation($input: BucketCreateInput!) { bucketCreate(input: $input) { id name } }`,
        { input },
      )
      return data.bucketCreate
    },
  }
}

export type RailwayClient = ReturnType<typeof createClient>
