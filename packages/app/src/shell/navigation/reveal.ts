import { createSignal } from "solid-js"
import type { ServerConnection } from "@/runtime/server/registry"

export const [revealTarget, revealSession] = createSignal<{ server: ServerConnection.Key; id: string }>()

export const [messageTarget, revealMatch] = createSignal<{
  server: ServerConnection.Key
  id: string
  messageID: string
  query: string
}>()
