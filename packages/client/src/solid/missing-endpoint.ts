import { ClientError } from "../promise"

// A 404 is declared, so the client tries to parse an old server's non-JSON response as a tagged error.
export function missingEndpoint(error: unknown) {
  if (!(error instanceof ClientError)) return false
  if (error.reason !== "UnexpectedStatus" && error.reason !== "UnsupportedContentType") return false
  return (error.cause as { status?: number } | undefined)?.status === 404
}
