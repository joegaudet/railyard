import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { buildSchema, Kind, parse, validate } from 'graphql'
import type { OperationDefinitionNode } from 'graphql'

/**
 * The real Railway schema. Each query of the client must be valid against it. The schema
 * itself breaks one rule of graphql-js 17 (a deprecated field that implements an interface
 * field), so the build does not check the schema. It still checks each query.
 */
const schema = buildSchema(
  readFileSync(new URL('./fixtures/railway.graphql', import.meta.url), 'utf8'),
  { assumeValid: true },
)

/** A handler gives the value of one root field, from the variables of the request. */
export type Handler = (variables: Record<string, unknown>) => unknown

export interface Call {
  /** The root fields of the operation, for example `['serviceCreate']`. */
  fields: string[]
  query: string
  variables: Record<string, unknown>
  headers: Record<string, string | string[] | undefined>
}

/**
 * A fake Railway GraphQL server on a free local port. It refuses a query that is not valid
 * against the real schema. The handlers give the data of each root field.
 */
export async function fakeRailway(handlers: Record<string, Handler>) {
  const calls: Call[] = []
  const server = createServer((req, res) => {
    let body = ''
    req.on('data', chunk => (body += chunk))
    req.on('end', () => {
      const { query, variables = {} } = JSON.parse(body) as {
        query: string
        variables?: Record<string, unknown>
      }
      const reply = (status: number, payload: unknown) => {
        res.writeHead(status, { 'content-type': 'application/json' })
        res.end(JSON.stringify(payload))
      }
      const document = parse(query)
      const errors = validate(schema, document)
      if (errors.length) return reply(400, { errors: errors.map(e => ({ message: e.message })) })
      const operation = document.definitions.find(
        (d): d is OperationDefinitionNode => d.kind === Kind.OPERATION_DEFINITION,
      )!
      const data: Record<string, unknown> = {}
      const fields: string[] = []
      for (const selection of operation.selectionSet.selections) {
        if (selection.kind !== Kind.FIELD) continue
        const name = selection.name.value
        fields.push(name)
        const handler = handlers[name]
        if (!handler)
          return reply(200, { data: null, errors: [{ message: `no handler: ${name}` }] })
        try {
          data[selection.alias?.value ?? name] = handler(variables)
        } catch (error) {
          return reply(200, { data: null, errors: [{ message: (error as Error).message }] })
        }
      }
      calls.push({ fields, query, variables, headers: req.headers })
      reply(200, { data })
    })
  })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  return {
    endpoint: `http://127.0.0.1:${port}/graphql/v2`,
    calls,
    /** The root fields of each call, in order. */
    fields: () => calls.flatMap(call => call.fields),
    close: () =>
      new Promise<void>(resolve => {
        server.close(() => resolve())
        // fetch keeps its connections open, and close() waits for them.
        server.closeAllConnections()
      }),
  }
}

/** A GraphQL connection of the nodes. */
export const edges = <T>(nodes: T[]) => ({ edges: nodes.map(node => ({ node })) })
