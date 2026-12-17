export * as UsageRegistry from "./registry.js"

import { createHmac, randomBytes } from "node:crypto"
import type { UsageLimits } from "@opencode/schema/usage-limits"
import { makeGlobalNode, makeLocationNode } from "@opencode/util/effect/app-node"
import { Context, Effect, Layer } from "effect"
import { Credential } from "../credential.js"
import { Integration } from "../integration.js"
import { IntegrationConnection } from "../integration/connection.js"
import { Database } from "../database/database.js"
import { KVTable } from "../kv/sql.js"
import { eq } from "drizzle-orm"
import { Location } from "../location.js"
import { Environment } from "../environment/index.js"
import { Model } from "../model.js"
import { Provider } from "../provider.js"
import { ChatGPTUsage } from "./chatgpt.js"
import { CopilotUsage } from "./copilot.js"
import { GoUsage } from "./go.js"
import { AlibabaUsage } from "./alibaba.js"
import { AntigravityUsage } from "./antigravity.js"
import { BedrockUsage } from "./bedrock.js"
import { ConsoleUsage } from "./console.js"
import { ConsoleAccess } from "../console-access.js"
import { configDirs } from "../plugin/provider/claude-agent/claude/folders.js"

export type Route = {
  integrationID: Integration.ID
  provider?: Provider.Info
  connection?: IntegrationConnection.Info
  credential?: Credential.Value
  model?: Pick<Model.RuntimeInfo, "settings" | "headers"> &
    Partial<Pick<Model.RuntimeInfo, "modelID" | "package" | "canonical">>
  folder?: string
}

/** Internal pairing only. Only `connection` may cross the server boundary. */
export type Entry = { connection: UsageLimits.Connection; route: Route }

const runtimes = new Set(["ollama", "lmstudio", "llama.cpp", "llamacpp", "localai", "vllm"])

// Inspect the effective endpoint, not the model name: Qwen and Ollama also have hosted routes.
export function local(id: string, settings: Model.RuntimeInfo["settings"], pkg?: string) {
  // A local proxy for a provider's native SDK still uses its cloud account and spending limits.
  if (pkg?.startsWith("@opencode/ai/providers/") && !pkg.endsWith("-compatible") && !runtimes.has(id)) return false
  const endpoint = settings?.baseURL ?? settings?.endpoint
  if (typeof endpoint !== "string" || !endpoint) return runtimes.has(id)
  const url = URL.parse(endpoint)
  if (!url || (url.protocol !== "http:" && url.protocol !== "https:")) return false
  const host = url.hostname.replace(/\.$/, "")
  return (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host === "[::1]" ||
    host === "0.0.0.0" ||
    /^127\.\d+\.\d+\.\d+$/.test(host)
  )
}

export function localRoute(route: Route) {
  return local(
    route.provider?.id ?? route.integrationID,
    route.model?.settings ?? route.provider?.settings,
    route.model?.package ?? route.provider?.package,
  )
}

type IdentityFields = Pick<UsageLimits.Connection, "id" | "accountID">
export class Identity extends Context.Service<Identity, (route: Route, boundary?: "budget") => IdentityFields>()(
  "@opencode/UsageIdentity",
) {}

const authFields = ["apiKey", "accessToken", "authToken", "gatewayApiKey", "apiToken", "bearerToken"] as const
const routeFields = ["baseURL", "endpoint", "project", "projectId", "organization", "region", "profile"] as const

export function authHeaders(headers: Readonly<Record<string, string>> | undefined) {
  return Object.entries(headers ?? {})
    .filter(([name]) =>
      /authorization|api[-_]?key|token|^(openai|bigmodel)-(organization|project)$|^anthropic-workspace-id$|^x-goog-user-project$|^x-(opencode-)?org-id$|^x-kilocode-organizationid$/i.test(
        name,
      ),
    )
    .map(([name, value]) => [name.toLowerCase(), value])
    .sort(([a], [b]) => a.localeCompare(b))
}

function principal(auth: Credential.Value | undefined) {
  const data = auth?.metadata
  const value = (key: string) => {
    const item = data?.[key]
    return (typeof item === "string" && item.length > 0) || typeof item === "number" ? item : undefined
  }
  const user = value("accountID") ?? value("sub") ?? value("userID") ?? value("accountId")
  const scope = [
    value("orgID"),
    value("workspaceID"),
    value("projectID"),
    value("tenantID"),
    value("enterpriseUrl"),
    value("instanceUrl"),
    value("profile"),
  ]
  return { user, scope }
}

class Salt extends Context.Service<Salt, string>()("@opencode/UsageSalt") {}

const salt = makeGlobalNode({
  service: Salt,
  deps: [Database.node],
  layer: Layer.effect(
    Salt,
    Effect.gen(function* () {
      const db = (yield* Database.Service).db
      const key = "usage:identity"
      const read = () =>
        db.select({ value: KVTable.value }).from(KVTable).where(eq(KVTable.key, key)).get().pipe(Effect.orDie)
      const stored = yield* read()
      if (typeof stored?.value === "string") return stored.value
      // Two servers may open the same profile concurrently. Both must use the winning salt.
      yield* db
        .insert(KVTable)
        .values({ key, value: randomBytes(32).toString("hex") })
        .onConflictDoNothing()
        .run()
        .pipe(Effect.orDie)
      const row = yield* read()
      if (typeof row?.value !== "string") return yield* Effect.die("Invalid usage identity")
      return row.value
    }),
  ),
})

export class ScopeKey extends Context.Service<ScopeKey, string>()("@opencode/UsageScope") {}

export const scopeKey = makeLocationNode({
  service: ScopeKey,
  deps: [salt, Location.node],
  layer: Layer.effect(
    ScopeKey,
    Effect.gen(function* () {
      const secret = yield* Salt
      const location = yield* Location.Service
      return createHmac("sha256", secret)
        .update(JSON.stringify([location.workspaceID, location.directory]))
        .digest("hex")
    }),
  ),
})

export class BudgetScope extends Context.Service<BudgetScope, string>()("@opencode/UsageBudgetScope") {}

// Only monetary aggregates share a boundary across local folders. Remote locations stay isolated.
export const budgetScope = makeLocationNode({
  service: BudgetScope,
  deps: [salt, Location.node, Environment.node, scopeKey],
  layer: Layer.effect(
    BudgetScope,
    Effect.gen(function* () {
      const secret = yield* Salt
      const location = yield* Location.Service
      const environment = yield* Environment.Service
      const scope = yield* ScopeKey
      return createHmac("sha256", secret)
        .update(JSON.stringify(["budget", location.workspaceID, environment.local ? null : scope]))
        .digest("hex")
    }),
  ),
})

// Local observations are scoped to one database and Location, even for the same provider account.
export const identity = makeLocationNode({
  service: Identity,
  deps: [scopeKey, budgetScope],
  layer: Layer.effect(
    Identity,
    Effect.gen(function* () {
      const scope = Buffer.from(yield* ScopeKey, "hex")
      const budget = Buffer.from(yield* BudgetScope, "hex")
      return Identity.of((route, boundary) => {
        const digest = (data: unknown[]) =>
          createHmac("sha256", boundary === "budget" ? budget : scope)
            .update(JSON.stringify(data))
            .digest("hex")
        const settings = route.model?.settings ?? route.provider?.settings
        const auth = route.credential
        const bedrock = BedrockUsage.scope(route)
        const azure = route.provider?.id === Provider.ID.azure && route.integrationID === "azure"
        const resource =
          azure && settings?.resourceName === route.provider?.settings?.resourceName
            ? auth?.metadata?.resourceName
            : undefined
        const owner = principal(auth)
        const vertex = route.provider?.id === Provider.ID.googleVertex
        const zen = route.provider?.id === Provider.ID.opencode && route.integrationID === "opencode"
        const adc = vertex && auth?.type === "external" && auth.methodID === "google-adc" ? auth.metadata : undefined
        // OpenAIPlugin switches the provider-wide overlay with the active login. The other
        // saved logins must retain their own issuer, even while the API key is selected.
        const realm = [
          route.integrationID,
          ...routeFields.map((field) => {
            // Match Endpoint.render: trailing slashes do not select a different account.
            const raw = settings?.[field]
            const value = field === "baseURL" && typeof raw === "string" ? raw.replace(/\/+$/, "") : raw
            if (field === "profile" && bedrock.length) return undefined
            if (field === "baseURL" && route.integrationID.startsWith("alibaba"))
              return AlibabaUsage.origin(route, value) ?? value
            if (zen && field === "baseURL" && typeof value === "string" && ConsoleUsage.bases.includes(value))
              return "opencode"
            if (
              field === "baseURL" &&
              route.provider?.id === "opencode-go" &&
              route.integrationID === "opencode-go" &&
              typeof value === "string" &&
              GoUsage.source.bases.includes(value)
            )
              return "opencode-go"
            // The provider overlay contains the active ADC selection, even for inactive entries.
            if (field === "project" && typeof adc?.project === "string" && value === route.provider?.settings?.project)
              return adc.project
            // Copilot chooses a plan host and adds /v1 for Messages on the same grant.
            if (
              field === "baseURL" &&
              route.integrationID === "github-copilot" &&
              route.provider?.id === Provider.ID.githubCopilot &&
              typeof value === "string" &&
              CopilotUsage.forRoute(route).bases.includes(value) &&
              auth
            )
              return CopilotUsage.source.provider
            if (
              field !== "baseURL" ||
              route.integrationID !== "openai" ||
              route.provider?.id !== Provider.ID.openai ||
              typeof value !== "string" ||
              !ChatGPTUsage.source.bases.includes(value)
            )
              return value
            if (auth?.type === "key") return ChatGPTUsage.apiBase
            const methods = ChatGPTUsage.source.auth
            return auth?.type === "oauth" && methods !== "key" && methods.includes(auth.methodID)
              ? ChatGPTUsage.codexBase
              : value
          }),
          ...(route.provider?.id === Provider.ID.claudeAgent
            ? [route.folder ?? configDirs(settings?.configDir)[0] ?? process.env.CLAUDE_CONFIG_DIR]
            : []),
          ...owner.scope,
          ...bedrock,
          ...(route.integrationID === "cloudflare-workers-ai" || route.integrationID === "cloudflare-ai-gateway"
            ? ["accountId", "gatewayId"].map((field) => {
                const value = settings?.[field]
                if (settings?.baseURL || value !== route.provider?.settings?.[field]) return value
                return auth?.metadata?.[field] ?? value
              })
            : []),
          ...(azure
            ? [
                "resourceName",
                typeof resource === "string" && resource.trim() ? resource.trim() : settings?.resourceName,
              ]
            : []),
          ...(settings?.workspaceID !== undefined ? ["workspaceID", settings.workspaceID] : []),
          ...(zen && auth && ConsoleAccess.server(auth) !== ConsoleAccess.defaultServer
            ? [ConsoleAccess.server(auth)]
            : []),
          ...(vertex
            ? [
                typeof adc?.location === "string" && settings?.location === route.provider?.settings?.location
                  ? adc.location
                  : settings?.location,
              ]
            : []),
        ]
        const accountID = owner.user === undefined ? undefined : digest(["account", ...realm, owner.user])
        // An unknown issuer subject cannot prove continuity across replacement of the grant.
        const grant = auth?.type === "oauth" && !accountID ? auth.refresh || auth.access : undefined
        const id = digest([
          "route",
          ...realm,
          route.provider?.id,
          IntegrationConnection.key(route.connection),
          accountID,
          auth?.type,
          auth?.type === "key" ? auth.key : auth?.methodID,
          grant,
          ...(!auth ? authFields.map((field) => settings?.[field]) : [settings?.gatewayApiKey]),
          authHeaders(route.model?.headers ?? route.provider?.headers),
        ])
        return { id, accountID }
      })
    }),
  ),
})

export class Service extends Context.Service<
  Service,
  {
    list: (observed?: (id: string) => boolean) => Effect.Effect<UsageLimits.Connection[]>
    entries: (observed?: (id: string) => boolean) => Effect.Effect<Entry[]>
  }
>()("@opencode/UsageRegistry") {}

export const node = makeLocationNode({
  service: Service,
  deps: [identity, Provider.node, Model.node, Integration.node, Credential.node],
  layer: Layer.effect(
    Service,
    Effect.gen(function* () {
      const identify = yield* Identity
      const integrations = yield* Integration.Service
      const providers = yield* Provider.Service
      const models = yield* Model.Service
      const credentials = yield* Credential.Service
      const entries = Effect.fn("UsageRegistry.entries")(function* (observed?: (id: string) => boolean) {
        const available = yield* providers.available()
        const byProvider = Map.groupBy(
          yield* models.available(["chat", "decision", "image", "video", "embedding", "transcription", "realtime"]),
          (item) => item.providerID,
        )
        const integrationsList = yield* integrations.list()
        // Read stored values in one batch: resolving inactive OAuth connections can refresh them.
        const saved = new Map((yield* credentials.all()).map((entry) => [entry.id, entry.value]))
        const byID = new Map(integrationsList.map((entry) => [entry.id, entry]))
        const routes = Map.groupBy(available, (p) => p.integrationID ?? Integration.ID.make(p.id))
        const rows: Entry[] = []
        for (const integrationID of new Set([...byID.keys(), ...routes.keys()])) {
          const entry = byID.get(integrationID)
          // agy reports one current external login. Multiple saved links cannot identify distinct Google accounts.
          const connections =
            (integrationID === AntigravityUsage.id ? entry?.connections.slice(0, 1) : entry?.connections) ?? []
          const order = connections.map(IntegrationConnection.key).sort()
          for (const provider of routes.get(integrationID) ?? [undefined]) {
            const info = {
              integrationID,
              providerID: provider?.id,
              name: provider?.name || entry?.name || integrationID,
            }
            const overlays = provider ? overrides(provider, byProvider.get(provider.id) ?? []) : []
            const add = (
              route: Route,
              details: Pick<UsageLimits.Connection, "method" | "active" | "needsAuth" | "ordinal">,
            ) => {
              const base = identify(route)
              rows.push({ connection: { ...info, ...base, ...details }, route })
              const distinct = new Map<
                string,
                { identity: IdentityFields; models: Set<Model.ID>; model: Route["model"] }
              >()
              for (const model of overlays) {
                const identity = identify({ ...route, model })
                const folders = provider?.id === Provider.ID.claudeAgent ? configDirs(model.settings?.configDir) : []
                if (base.id === identity.id && folders.length < 2) continue
                const group = folders.length > 1 ? JSON.stringify([identity.id, ...folders]) : identity.id
                const existing = distinct.get(group)
                if (existing) existing.models.add(model.id)
                else distinct.set(group, { identity, models: new Set([model.id]), model })
              }
              for (const group of distinct.values())
                rows.push({
                  route: { ...route, model: group.model },
                  connection: {
                    ...info,
                    ...details,
                    ...group.identity,
                    method: details.method === "keyless" ? "config" : details.method,
                    modelIDs: [...group.models],
                  },
                })
            }
            for (const [index, connection] of connections.entries()) {
              const credential =
                connection.type === "credential"
                  ? saved.get(connection.id)
                  : Credential.Key.make({ type: "key", key: process.env[connection.name] ?? "" })
              if (!credential) continue
              add(
                { provider, integrationID, connection, credential },
                {
                  method: connection.type === "env" ? "env" : connection.method,
                  active: index === 0,
                  ordinal:
                    connections.length > 1 ? order.indexOf(IntegrationConnection.key(connection)) + 1 : undefined,
                  needsAuth: connection.status?.status === "needs_auth",
                },
              )
            }
            if (!provider) continue
            // An auto provider can serve models without an integration. Ignore empty catalog placeholders.
            if (provider.activation !== "enabled" && (entry || !provider.package || !byProvider.has(provider.id)))
              continue
            const settings = provider.settings
            // The free catalog inserts this sentinel even on a clean profile.
            if (provider.id === Provider.ID.opencode && settings?.apiKey === "public") {
              const base = identify({ provider, integrationID })
              if (!connections.length && observed?.(base.id))
                rows.push({
                  connection: { ...info, ...base, method: "keyless", active: true, needsAuth: false },
                  route: { provider, integrationID },
                })
              continue
            }
            const configured =
              (BedrockUsage.endpoint(provider.package) && BedrockUsage.staticCredentials(settings?.credentials)) ||
              authFields.some((field) => typeof settings?.[field] === "string" && settings[field]) ||
              authHeaders(provider.headers).length > 0
            if (connections.length && !configured) continue
            add(
              { provider, integrationID },
              {
                method: configured
                  ? "config"
                  : BedrockUsage.endpoint(provider.package) ||
                      (provider.id === Provider.ID.googleVertex && settings?.project)
                    ? "external"
                    : "keyless",
                active: !connections.length,
                needsAuth: false,
              },
            )
          }
        }
        const expanded = new Map<string, Entry>()
        for (const row of rows) {
          const route = row.route
          if (localRoute(route)) continue
          const settings = (route.model ?? route.provider)?.settings
          if (route.provider?.id !== Provider.ID.claudeAgent || settings?.apiKey || settings?.authToken) {
            expanded.set(row.connection.id, row)
            continue
          }
          const folders = [...new Set(configDirs(settings?.configDir))]
          if (!folders.length) expanded.set(row.connection.id, row)
          for (const [index, folder] of folders.entries()) {
            const selected = { ...route, folder }
            const connection = {
              ...row.connection,
              ...identify(selected),
              active: row.connection.active && index === 0,
            }
            if (!expanded.has(connection.id)) expanded.set(connection.id, { route: selected, connection })
          }
        }
        const result = [...expanded.values()]
        const accounts = result.filter((entry) => entry.connection.providerID === Provider.ID.claudeAgent)
        if (accounts.length > 1) {
          for (const [index, entry] of accounts.entries())
            entry.connection = { ...entry.connection, ordinal: index + 1 }
        }
        return result
      })
      return Service.of({
        entries,
        list: (observed) => entries(observed).pipe(Effect.map((rows) => rows.map((row) => row.connection))),
      })
    }),
  ),
})

// Model and variant overlays can substitute the endpoint or key. Ignore unrelated generation options.
function overrides(provider: Provider.Info, models: readonly Model.Info[]) {
  const fields = [
    ...authFields,
    ...routeFields,
    "configDir",
    "location",
    "workspaceID",
    "resourceName",
    "accountId",
    "gatewayId",
  ]
  const headers = JSON.stringify(authHeaders(provider.headers))
  const changed = (model: Pick<Model.Info, "settings" | "headers" | "package">) =>
    BedrockUsage.endpoint(model.package ?? provider.package) !== BedrockUsage.endpoint(provider.package) ||
    (BedrockUsage.endpoint(provider.package) && model.settings?.credentials !== provider.settings?.credentials) ||
    fields.some((field) => model.settings?.[field] !== provider.settings?.[field]) ||
    JSON.stringify(authHeaders(model.headers)) !== headers
  return models.flatMap((model) => {
    const result = changed(model) ? [model] : []
    for (const variant of model.variants) {
      if (
        !variant.headers &&
        !variant.settings?.credentials &&
        !fields.some((key) => variant.settings?.[key] !== undefined)
      )
        continue
      const merged = {
        ...model,
        settings: Provider.mergeOverlay(model.settings, variant.settings),
        headers: Provider.mergeHeaders(model.headers, variant.headers),
      }
      if (changed(merged)) result.push(merged)
    }
    return result
  })
}
