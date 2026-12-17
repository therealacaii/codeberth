import { lastAssistantWithUsage } from "@opencode/client/solid"
import { createKeyed, type MountedSession } from "@opencode/plugin/gui"
import { createMemo, createSignal, onCleanup } from "solid-js"

// These are retention estimates, not provider guarantees. A proxy does not inherit
// the upstream model's policy. Start at the request, never at the end of streaming.
function lifetime(provider: string, model: string, oauth: boolean, ttl?: string) {
  const units = { ms: 1, s: 1000, m: 60_000, h: 3600_000, d: 86400_000 }
  const match = ttl?.trim().match(/^(\d+(?:\.\d+)?)(ms|s|m|h|d)$/)
  const unit = Object.entries(units).find(([name]) => name === match?.[2])

  const configured = match && unit ? Number(match[1]) * unit[1] : undefined

  if (
    (configured === 5 * units.m || configured === units.h) &&
    [
      "anthropic",
      "moonshotai",
      "moonshotai-cn",
      "kimi-code-plan-global",
      "kimi-code-plan-cn",
      "kimi-for-coding",
      "kimi",
      "kimi-code",
    ].includes(provider)
  )
    return configured

  if (provider === "deepseek") return units.d

  if (provider === "opencode-go" && model === "deepseek-v4.1-flash") return units.h

  const version = /^gpt-(\d+)(?:\.(\d+))?(?:-[a-z0-9]+)*$/i.exec(model)

  if (provider === "openai" && oauth && version && (+version[1] > 5 || (+version[1] === 5 && +version[2] >= 6)))
    return 30 * units.m

  return 5 * units.m
}

export function cacheClock(current: () => { session: MountedSession; oauth: boolean } | undefined, child?: string) {
  const [now, tick] = createSignal(Date.now())

  const observation = createMemo(() => {
    const item = current()
    const session = item?.session

    if (!session?.id || !item) return

    const data = session.server.data

    const id = child ?? session.id
    const message = lastAssistantWithUsage(data.session.message.list(id), data.session.get(id)?.revert?.messageID)

    if (!message?.time.completed || message.error || message.finish === "error") return

    const route = message.model
    const location = { directory: session.directory }

    const model = data.location.model
      .list(location)
      ?.find((model) => model.providerID === route.providerID && model.id === route.id)

    const provider = data.location.provider.list(location)?.find((provider) => provider.id === route.providerID)

    const ttl = lifetime(
      route.providerID,
      route.id,
      item.oauth,
      model?.settings?.cache?.ttl ?? provider?.settings?.cache?.ttl,
    )

    const cache = message.tokens.cache
    const total = message.tokens.input + cache.read + cache.write

    return { route, cache, share: total ? cache.read / total : undefined, ttl, expires: message.time.created + ttl }
  })

  // The old Quota GUI counts elapsed time after expiry.
  createKeyed(
    () => observation()?.expires,
    () => {
      tick(Date.now())

      const timer = setInterval(() => tick(Date.now()), 1000)

      onCleanup(() => clearInterval(timer))
    },
  )

  return createMemo(() => {
    const item = observation()

    if (!item) return
    const expired = item.expires <= now()
    const seconds = Math.abs(Math.ceil((item.expires - now()) / 1000))
    const pad = (n: number) => String(n).padStart(2, "0")
    const minutes = Math.floor(seconds / 60)
    const clock = minutes >= 60 ? `${Math.floor(minutes / 60)}:${pad(minutes % 60)}` : String(minutes)

    return { ...item, expired, text: `${clock}:${pad(seconds % 60)}`, low: seconds * 1000 <= item.ttl * 0.2 }
  })
}

export function cacheReuse(ratio?: number) {
  if (ratio === undefined || !Number.isFinite(ratio) || ratio < 0 || ratio > 1) return
  const text = (ratio * 100).toFixed(2)
  const percent = ratio > 0 && text === "0.00" ? "<0.01%" : `${text}%`
  // The host encodes both missing telemetry and a true zero as zero.
  const band = ratio === 0 ? "unknown" : ratio <= 0.5 ? "cacheLow" : ratio < 0.9 ? "cachePartial" : "cacheHit"

  return { percent, band } as const
}
