import { Project } from "@opencode/schema/project"
import { Schema } from "effect"
import { HttpApiEndpoint, OpenApi } from "effect/http-api"
import { ConflictError, ServiceUnavailableError } from "../../errors.js"

const params = { projectID: Project.ID }
const url = "/api/experimental/projectInstructions/:projectID"
const document = Schema.Struct({
  path: Schema.String,
  text: Schema.String,
  exists: Schema.Boolean,
  applies: Schema.Boolean,
  revision: Schema.String,
})

export const ProjectInstructionsEndpoints = [
  HttpApiEndpoint.get("projectInstructions.get", url, {
    params,
    success: document,
    error: ServiceUnavailableError,
  }).annotateMerge(
    OpenApi.annotations({
      identifier: "experimental.projectInstructions.get",
      description:
        "Read the project's root instruction file. Experimental: may change without compatibility guarantees.",
    }),
  ),
  HttpApiEndpoint.put("projectInstructions.save", url, {
    params,
    payload: Schema.Struct({ text: Schema.String.check(Schema.isMaxLength(262144)), revision: Schema.String }),
    success: document,
    error: [ConflictError, ServiceUnavailableError],
  }).annotateMerge(
    OpenApi.annotations({
      identifier: "experimental.projectInstructions.save",
      description:
        "Save the project's root instruction file. Experimental: may change without compatibility guarantees.",
    }),
  ),
]
