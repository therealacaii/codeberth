export * as GlmQuota from "./glm.js"

import { createHash, createHmac, randomBytes } from "node:crypto"
import type { UsageLimits } from "@opencode/schema/usage-limits"
import { Clock, Effect, Option, Schema } from "effect"
import { Credential } from "../credential.js"
import { Integration } from "../integration.js"
import { KV } from "../kv.js"
import { QuotaRecovery } from "./recovery.js"

// Unofficial personal-plan endpoints. Never use a user-configured model base URL here.
const hosts = { zai: "https://api.z.ai", zhipu: "https://open.bigmodel.cn" }
const secret = randomBytes(32)
function token(
  credential: string,
  selection: unknown,
  card: { recordId: string | number; grantType?: string; resetType: string; expiresAt?: number },
) {
  return createHmac("sha256", secret)
    .update(JSON.stringify([credential, selection, card.recordId, card.grantType, card.resetType, card.expiresAt]))
    .digest("hex")
}
export function listURL(region: keyof typeof hosts) {
  return new URL("/api/biz/customer-package-reset/list?targetType=PERSONAL", hosts[region])
}

const records = Schema.Array(
  Schema.Union([
    Schema.Struct({ available: Schema.Literal(false) }),
    Schema.Struct({
      recordId: Schema.Union([Schema.NonEmptyString, Schema.Int]),
      available: Schema.Literal(true),
      grantType: Schema.optional(Schema.NonEmptyString),
      resetType: Schema.optional(Schema.Literals(["FIVE_HOUR", "WEEK"])),
      expireTime: Schema.optional(Schema.String),
      status: Schema.optional(Schema.String),
      consumed: Schema.optional(Schema.Boolean),
      redeemed: Schema.optional(Schema.Boolean),
      free: Schema.optional(Schema.Boolean),
      price: Schema.optional(Schema.Unknown),
      cost: Schema.optional(Schema.Unknown),
    }),
  ]),
)
const decode = Schema.decodeUnknownOption(
  Schema.Struct({
    success: Schema.Literal(true),
    code: Schema.Literals([0, 200]),
    data: Schema.Struct({
      targetType: Schema.optional(Schema.Literal("PERSONAL")),
      customerId: Schema.optional(Schema.Unknown),
      fiveHourResets: records,
      weekResets: records,
    }),
  }),
)

function inventory(payload: unknown, now: number) {
  const result = Option.getOrUndefined(decode(payload))
  if (!result) return
  const groups = [
    ["FIVE_HOUR", result.data.fiveHourResets],
    ["WEEK", result.data.weekResets],
  ] as const
  const cards = groups.flatMap(([bucket, values]) =>
    values.flatMap((card) => {
      if (
        !card.available ||
        card.consumed ||
        card.redeemed ||
        (card.status && card.status.toLowerCase() !== "available")
      )
        return []
      const resetType = card.resetType ?? bucket
      if (resetType !== bucket) return []
      // The plan notices specify UTC+8 only for their own dates, not for expireTime.
      const time =
        card.expireTime && /^\d{4}-\d\d-\d\d[T ]\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(card.expireTime)
          ? Date.parse(card.expireTime)
          : NaN
      const expiresAt = Number.isFinite(time) ? time : undefined
      if (expiresAt !== undefined && expiresAt <= now) return []
      const paid = card.free === false || [card.price, card.cost].some((value) => value !== undefined && value !== 0)
      const free = paid ? false : card.free === true || card.price === 0 || card.cost === 0 || null
      return [{ recordId: card.recordId, grantType: card.grantType, resetType, expiresAt, free }]
    }),
  )
  return { cards, customer: result.data.targetType === "PERSONAL" ? result.data.customerId : undefined }
}

function selectable(card: NonNullable<ReturnType<typeof inventory>>["cards"][number]) {
  return (
    card.free !== false &&
    !!card.grantType &&
    ["GLOBAL", "DIRECT", "FREE"].includes(card.grantType) &&
    card.expiresAt !== undefined &&
    !!String(card.recordId).trim()
  )
}

/** Suitable windows only. A grant type is not proof that redemption is free. */
export function candidates(payload: unknown, window: "FIVE_HOUR" | "WEEK", now: number) {
  const data = inventory(payload, now)
  return data && suitable(data.cards, window, now)
}

function suitable(
  cards: NonNullable<ReturnType<typeof inventory>>["cards"],
  window: "FIVE_HOUR" | "WEEK",
  now: number,
) {
  return cards
    .flatMap((card) =>
      card.free !== false &&
      card.grantType &&
      card.expiresAt !== undefined &&
      card.expiresAt > now &&
      (card.resetType === window || card.resetType === "WEEK")
        ? [{ ...card, expiresAt: card.expiresAt }]
        : [],
    )
    .toSorted((a, b) => Number(a.resetType !== window) - Number(b.resetType !== window) || a.expiresAt - b.expiresAt)
}

export async function list(
  region: UsageLimits.GlmInventory["region"],
  key: string,
  now: number,
  request: (url: URL, init: RequestInit) => Promise<Response> = fetch,
  owner?: { id: Credential.ID; selection: unknown },
): Promise<UsageLimits.GlmCard[] | null> {
  const response = await request(listURL(region), {
    method: "GET",
    headers: { Authorization: region === "zai" ? `Bearer ${key}` : key, Accept: "application/json" },
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  })
  if (!response.ok) return null
  const cards = inventory(await response.json(), now)?.cards
  return (
    cards?.map((card) => ({
      window: card.resetType === "WEEK" ? "week" : "five_hour",
      expiresAt: card.expiresAt,
      free: card.free ?? undefined,
      token: owner && selectable(card) ? token(owner.id, owner.selection, card) : undefined,
    })) ?? null
  )
}

export const read = Effect.fn("GlmQuota.read")(function* (input: UsageLimits.GlmInventory) {
  const integrations = yield* Integration.Service
  const credentials = yield* Credential.Service
  const id = Integration.ID.make(input.region === "zai" ? "zai-coding-plan" : "zhipuai-coding-plan")
  const active = integrations.connection
    .active(id)
    .pipe(Effect.map((item) => item?.type === "credential" && item.id === input.credentialID))
  if (!(yield* active)) return null
  const entry = yield* credentials.get(input.credentialID)
  if (entry?.integrationID !== id || entry.value.type !== "key") return null
  const key = entry.value.key
  const kv = yield* KV.Service
  const selection = yield* kv.get(Credential.selectionKey(id))
  const now = yield* Clock.currentTimeMillis
  const result = yield* Effect.tryPromise(() => list(input.region, key, now, fetch, { id: entry.id, selection })).pipe(
    Effect.orElseSucceed(() => null),
  )
  return (yield* active) && selection === (yield* kv.get(Credential.selectionKey(id))) ? result : null
})

const success = { success: Schema.Literal(true), code: Schema.Literals([0, 200]) }
const limits = Schema.decodeUnknownOption(
  Schema.Struct({
    ...success,
    data: Schema.Struct({
      targetType: Schema.optional(Schema.Literal("PERSONAL")),
      limits: Schema.Array(
        Schema.Struct({
          type: Schema.String,
          unit: Schema.Int,
          percentage: Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 100 })),
          usage: Schema.optional(Schema.Finite),
          currentValue: Schema.optional(Schema.Finite),
        }),
      ),
    }),
  }),
)
const accepted = Schema.decodeUnknownOption(Schema.Struct({ ...success, data: Schema.optional(Schema.Unknown) }))

export function region(id: string) {
  if (id === "zai-coding-plan") return "zai"
  if (id === "zhipuai-coding-plan") return "zhipu"
}

export function account(place: keyof typeof hosts, key: string) {
  return `glm:${place}:${createHash("sha256").update(key).digest("hex")}`
}

export function place(account: string) {
  if (account.startsWith("glm:zai:")) return "zai"
  if (account.startsWith("glm:zhipu:")) return "zhipu"
}

export const open = Effect.fn("GlmQuota.open")(function* (
  place: keyof typeof hosts,
  expected: string,
  review?: { credentialID: Credential.ID; manual: boolean },
) {
  const integrations = yield* Integration.Service
  const credentials = yield* Credential.Service
  const kv = yield* KV.Service
  const id = Integration.ID.make(place === "zai" ? "zai-coding-plan" : "zhipuai-coding-plan")
  const active = Effect.gen(function* () {
    const selection = yield* kv.get(Credential.selectionKey(id))
    if (selection !== undefined && typeof selection !== "string") return
    const connection = yield* integrations.connection.active(id)
    if (connection?.type !== "credential" || (review && connection.id !== review.credentialID)) return
    const entry = yield* credentials.get(connection.id)
    if (entry?.integrationID !== id || entry.value.type !== "key" || !entry.value.key) return
    if (account(place, entry.value.key) !== expected) return
    return { key: entry.value.key, selection, id: connection.id }
  })
  const selected = yield* active
  if (!selected) return yield* Effect.fail("unavailable")
  const stillActive = active.pipe(
    Effect.map((item) => item?.id === selected.id && item.selection === selected.selection),
  )
  const request = async (url: URL, body?: string): Promise<unknown> => {
    const response = await fetch(url, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: place === "zai" ? `Bearer ${selected.key}` : selected.key,
        Accept: "application/json",
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      redirect: "error",
      signal: AbortSignal.timeout(8000),
      body,
    })
    if (!response.ok) throw Error("GLM unavailable")
    return response.json()
  }
  const grants = new Map<string, { recordId: string | number; grantType: string; resetType: string }>()
  const inspect = Effect.tryPromise(async () => {
    const [usage, payload] = await Promise.all([
      request(new URL("/api/monitor/usage/quota/limit", hosts[place])),
      request(listURL(place)),
    ])
    const rows = Option.getOrUndefined(limits(usage))?.data.limits.filter(
      (row) => row.type === "TOKENS_LIMIT" || row.type === "CREDIT_LIMIT",
    )
    const exhausted = (unit: number) => {
      const matches = rows?.filter((row) => row.unit === unit)
      if (matches?.length !== 1) throw Error("Ambiguous GLM limit")
      const row = matches[0]
      if (row.type === "CREDIT_LIMIT" && row.usage !== undefined && row.usage > 0 && row.currentValue !== undefined)
        return row.currentValue >= row.usage
      return row.percentage === 100
    }
    const weekly = exhausted(6)
    const hourly = exhausted(3)
    const data = inventory(payload, Date.now())
    if (!data || new Set(data.cards.map((card) => String(card.recordId))).size !== data.cards.length)
      throw Error("Invalid GLM inventory")
    // Some responses use unquoted integers beyond JSON's safe precision.
    const customer = data.customer
    const owner =
      (typeof customer === "string" && /^[1-9]\d*$/.test(customer)) ||
      (typeof customer === "number" && Number.isSafeInteger(customer) && customer > 0)
        ? createHash("sha256").update(`${place}:${customer}`).digest("hex")
        : undefined
    grants.clear()
    return {
      accountId: expected,
      region: place,
      owner,
      ordinaryUsageAllowed: !weekly && !hourly,
      available: data.cards.filter(selectable).length,
      eligible(now: number): QuotaRecovery.Grant[] {
        if (!weekly && !hourly) return []
        return suitable(data.cards, weekly ? "WEEK" : "FIVE_HOUR", now).flatMap((card) => {
          if ((!review?.manual && card.free !== true) || !selectable(card) || !card.grantType) return []
          const grant = { recordId: card.recordId, grantType: card.grantType, resetType: card.resetType }
          const key = JSON.stringify([grant, card.expiresAt])
          grants.set(key, grant)
          return [
            {
              id: key,
              free: card.free ?? undefined,
              token: token(selected.id, selected.selection, card),
              window: card.resetType === "WEEK" ? ("week" as const) : ("five_hour" as const),
              expiresAt: card.expiresAt,
            },
          ]
        })
      },
    }
  })
  return {
    selection: selected.selection,
    stillActive,
    inspect,
    apply: (requestId, card) =>
      Effect.tryPromise(async () => {
        const grant = grants.get(card.id)
        if (!grant || !card.expiresAt || card.expiresAt <= Date.now()) throw Error("GLM grant expired")
        const response = await request(
          new URL("/api/biz/customer-package-reset/use", hosts[place]),
          JSON.stringify({ targetType: "PERSONAL", ...grant, requestId }),
        )
        const result = Option.getOrUndefined(accepted(response))
        if (!result || result.data === false) throw Error("GLM reset unconfirmed")
        return { outcome: "reset" as const }
      }),
  } satisfies QuotaRecovery.Plan
})
