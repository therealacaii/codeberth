import { PersonalMemory } from "@opencode/schema/personal-memory"
import { Project } from "@opencode/schema/project"
import { Schema } from "effect"
import { HttpApiEndpoint, OpenApi } from "effect/http-api"
import { ConflictError, InvalidRequestError, ServiceUnavailableError } from "../../errors.js"

const root = "/api/experimental/memory"
const annotation = (operation: string, description: string) =>
  OpenApi.annotations({
    identifier: `experimental.memory.${operation}`,
    description: `${description} Experimental: may change without compatibility guarantees.`,
  })

export const MemoryEndpoints = [
  HttpApiEndpoint.get("memory.status", `${root}/status`, {
    success: Schema.Struct({ available: Schema.Boolean }),
  }).annotateMerge(annotation("status", "Check whether this server supports personal memory without reading entries.")),
  HttpApiEndpoint.get("memory.get", root, {
    success: PersonalMemory.Snapshot,
    error: ServiceUnavailableError,
  }).annotateMerge(annotation("get", "Read personal memory settings for this server.")),
  HttpApiEndpoint.put("memory.save", root, {
    payload: PersonalMemory.Snapshot,
    success: PersonalMemory.Snapshot,
    error: [ConflictError, InvalidRequestError, ServiceUnavailableError],
  }).annotateMerge(annotation("save", "Update personal memory settings for this server.")),
  HttpApiEndpoint.get("memory.preview", `${root}/preview`, {
    query: Schema.Struct({ projectID: Schema.optional(Project.ID) }),
    success: Schema.Struct({ selected: Schema.Array(Schema.String), omitted: Schema.Array(Schema.String) }),
    error: ServiceUnavailableError,
  }).annotateMerge(annotation("preview", "Preview which memory entries fit in a new model request.")),
]
