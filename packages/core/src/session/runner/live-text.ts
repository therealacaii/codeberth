export * as LiveText from "./live-text.js"

import type { SessionMessage } from "../message.js"

/**
 * Text streamed so far for the open text part of locally running assistant messages, keyed by
 * assistant message id. Deltas are only published as ephemeral events, so message reads overlay
 * it onto the running text part; this keeps clients that load a session mid-stream from seeing
 * an empty part.
 */
const live = new Map<string, { ordinal: number; text: string }>()

export function set(messageID: string, ordinal: number) {
  live.set(messageID, { ordinal, text: "" })
}

export function append(messageID: string, delta: string) {
  const part = live.get(messageID)
  if (!part) return
  const offset = part.text.length
  part.text += delta
  return offset
}

export function clear(messageID: string) {
  live.delete(messageID)
}

export function overlay(message: SessionMessage.Info): SessionMessage.Info
export function overlay(message: SessionMessage.MediaInfo): SessionMessage.MediaInfo
export function overlay(message: SessionMessage.Info | SessionMessage.MediaInfo) {
  if (message.type !== "assistant") return message
  const active = live.get(message.id)
  if (!active) return message
  const target = message.content.filter((part) => part.type === "text")[active.ordinal]
  if (!target) return message
  return {
    ...message,
    content: message.content.map((part) => part === target ? { ...target, text: active.text } : part),
  }
}
