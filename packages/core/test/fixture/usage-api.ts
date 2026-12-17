import { AppNodeBuilder } from "@opencode/core/effect/app-node-builder"
import { Integration } from "@opencode/core/integration"
import { Location } from "@opencode/core/location"
import { Provider } from "@opencode/core/provider"
import { AbsolutePath } from "@opencode/core/schema"
import { UsageRegistry } from "@opencode/core/usage/registry"
import { UsageRemote } from "@opencode/core/usage/remote"
import { UsageHistory } from "@opencode/core/usage/history"
import { LayerNode } from "@opencode/util/effect/layer-node"
import { Global } from "@opencode/util/global"
import { LayerNodePlatform } from "@opencode/util/effect/app-node-platform"
import { Effect, Layer } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"

export function usageApi(
  reply: (url: string, authorization: string, headers: Readonly<Record<string, string>>, method: string) => Response,
  config?: string,
) {
  const http = HttpClient.make((request) =>
    Effect.sync(() =>
      HttpClientResponse.fromWeb(
        request,
        reply(request.url, request.headers.authorization, request.headers, request.method),
      ),
    ),
  )
  return AppNodeBuilder.build(
    LayerNode.group([UsageRemote.node, UsageRegistry.identity, UsageHistory.node, Location.node]),
    [
      ...(config ? [Global.node.replace(Global.layerWith({ config }))] : []),
      Location.node.replace(Location.boundNode({ directory: AbsolutePath.make("/fixture") })),
      LayerNodePlatform.httpClient.replace(Layer.succeed(HttpClient.HttpClient, http)),
    ],
  )
}

export const apiEntry = Effect.fn(function* (name: string, key: string, baseURL: string, pkg = name) {
  const identify = yield* UsageRegistry.Identity
  const integrationID = Integration.ID.make(name)
  const providerID = Provider.ID.make(name)
  const route: UsageRegistry.Route = {
    integrationID,
    provider: { ...Provider.Info.empty(providerID), package: `@opencode/ai/providers/${pkg}`, settings: { baseURL } },
    credential: { type: "key", key },
  }
  const connection = {
    ...identify(route),
    name,
    integrationID,
    providerID,
    method: "key" as const,
    active: false,
    needsAuth: false,
  }
  return { route, connection }
})
