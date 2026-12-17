import { expect, test } from "bun:test"
import { Usage } from "@opencode/ai/effect"
import { UsageLedger } from "@opencode/core/usage/ledger"
import { UsagePricing } from "@opencode/core/usage/pricing"
import { Model } from "@opencode/schema/model"
import { Money } from "@opencode/schema/money"
import { Project } from "@opencode/schema/project"
import { Effect, Exit } from "effect"
import { TestClock } from "effect/testing"
import { it } from "./lib/effect"

const start = Date.UTC(2026, 11, 15, 1)
const usage = new Usage({
  inputTokens: 200000,
  nonCachedInputTokens: 100000,
  cacheReadInputTokens: 70000,
  cacheWriteInputTokens: 30000,
  outputTokens: 50000,
  reasoningTokens: 20000,
})
const text = {
  input: { price: 2, cache: { read: 1, write: 3 }, overrides: [{ when: { context: { gte: 200000 } }, price: 4 }] },
  output: { price: 10, reasoning: 15 },
}

test("inclusive tiers, cache and reasoning are priced once, independently of effective context", () => {
  expect(UsagePricing.estimate({ text }, usage, start)).toBeCloseTo(1.16, 9)
  expect(UsagePricing.estimate({ text }, new Usage({ ...usage, contextTokens: 199999 }), start)).toBeCloseTo(0.96, 9)
  expect(UsagePricing.estimate({ text: { ...text, input: { price: 1 } } }, usage, start)).toBeUndefined()
  expect(
    UsagePricing.estimate(
      { text: { ...text, input: { price: 1, cache: { read: 0.1, write: { "5m": 1, "1h": 2 } } } } },
      usage,
      start,
    ),
  ).toBeUndefined()
  expect(UsagePricing.estimate({ text }, new Usage({ totalTokens: 300 }), start)).toBeUndefined()
})

test("weekdays, UTC boundaries, national holidays, mode and missing calendars", () => {
  const cost = UsagePricing.tariff({
    text,
    multipliers: [
      {
        when: {
          utc_days: { in: ["mon", "tue", "wed", "thu", "fri"] },
          any: [{ all: [{ utc_hours: { gte: "01:00" } }, { utc_hours: { lt: "04:00" } }] }],
          not: { holiday: { equals: "CN" } },
        },
        factor: 2,
      },
      { when: { service_tier: { equals: "flex" } }, factor: 0.75 },
    ],
  })!
  expect(UsagePricing.estimate(cost, usage, start - 1)).toBeCloseTo(1.16)
  expect(UsagePricing.estimate(cost, usage, start)).toBeCloseTo(2.32)
  expect(UsagePricing.estimate(cost, usage, start, "flex")).toBeCloseTo(1.74)
  expect(UsagePricing.estimate(cost, usage, start + 3 * 3600000)).toBeCloseTo(1.16)
  expect(UsagePricing.estimate(cost, usage, Date.UTC(2026, 9, 1, 1))).toBeCloseTo(1.16)
  expect(UsagePricing.estimate(cost, usage, Date.UTC(2027, 1, 9, 1))).toBeCloseTo(1.16)
  expect(UsagePricing.estimate(cost, usage, Date.UTC(2028, 1, 9, 1))).toBeUndefined()
  const schedule = UsagePricing.schedule(cost)!
  expect(UsagePricing.period(schedule, start - 1)).toMatchObject({ peak: false, changesAt: start })
  expect(UsagePricing.period(schedule, start)).toMatchObject({ peak: true, changesAt: start + 3 * 3600000 })
  expect(UsagePricing.period(schedule, Date.UTC(2026, 9, 1, 1))).toMatchObject({
    peak: false,
    changesAt: Date.UTC(2026, 9, 8, 1),
  })
  expect(UsagePricing.period(schedule, Date.UTC(2028, 1, 9, 1))).toBeUndefined()
  expect(UsagePricing.tariff({ text, multipliers: [{ when: { any: { equals: "bad" } }, factor: 2 }] })).toBeUndefined()
})

test("price periods respect discounts, minute boundaries and ordered overrides without assuming a context", () => {
  const when = { utcHours: { gte: "14:30" } }
  const discounted = UsagePricing.schedule({ text, multipliers: [{ when, factor: { text: 0.5 } }] })!
  const boundary = Date.UTC(2026, 11, 15, 14, 30)
  expect(UsagePricing.period(discounted, boundary - 1)).toMatchObject({ peak: true, changesAt: boundary })
  expect(UsagePricing.period(discounted, boundary)).toMatchObject({
    peak: false,
    changesAt: Date.UTC(2026, 11, 16),
  })
  const override = UsagePricing.schedule({
    text: {
      input: {
        price: 2,
        overrides: [
          { when, price: 1 },
          { when: { utcHours: { gt: "20:00" } }, price: 2 },
        ],
      },
    },
  })!
  expect(UsagePricing.period(override, boundary)).toMatchObject({
    peak: false,
    changesAt: Date.UTC(2026, 11, 15, 20, 1),
  })
  const uncertain = UsagePricing.schedule({
    text,
    multipliers: [{ when: { ...when, context: { gt: 200000 } }, factor: 2 }],
  })!
  expect(UsagePricing.period(uncertain, boundary)).toBeUndefined()
  expect(UsagePricing.schedule({ text })).toBeUndefined()
})

test("image counts, search calls, text characters and duration have distinct units", () => {
  const cost = UsagePricing.tariff({
    image: { output: { unit: "image", price: 0.04 } },
    audio: { output: { unit: "minute", price: 0.12 } },
    video: { output: { unit: "second", price: 0.2 } },
    text: { input: { unit: "character", price: 10 } },
    web_search: { price: 14 },
  })!
  const meters = new Usage({
    image: { output: { images: 2 } },
    audio: { output: { seconds: 30 } },
    video: { output: { seconds: 4 } },
    experimental: { inputCharacters: 5000 },
    webSearches: 2,
  })
  expect(UsagePricing.estimate(cost, meters, start)).toBeCloseTo(1.018, 9)
  expect(
    UsagePricing.estimate(cost, new Usage({ ...meters, image: { output: { tokens: 200 } } }), start),
  ).toBeUndefined()
})

it.effect("save the price at dispatch, keeping reported zero, a free rate, a plan and an unknown rate distinct", () =>
  Effect.gen(function* () {
    const zero = Money.USDPerMillionTokens.zero
    const rows: UsageLedger.Attempt[] = []
    const run = (rate?: UsagePricing.Rate, plan = false, cost?: Usage["cost"]) =>
      Effect.gen(function* () {
        const ledger = UsageLedger.track(
          { connectionID: "fixture", modelID: Model.ID.make("example"), projectID: Project.ID.make("fixture") },
          [{ input: zero, output: zero, cache: { read: zero, write: zero } }],
          { operation: "chat" },
          UsageLedger.step(),
          (row, phase) =>
            Effect.sync(() => {
              if (phase === "finish") rows.push(row)
            }),
          () => ({ rate, plan }),
        )
        yield* ledger.begin
        yield* TestClock.adjust(1)
        yield* ledger.result({ usage: new Usage({ ...usage, cost }) })
        yield* ledger.close(Exit.void)
        return rows.at(-1)?.spend
      })
    const rate = { tariff: { text, multipliers: [{ when: { date: { gte: "2027-01-01" } }, factor: 2 }] } }
    yield* TestClock.setTime(Date.UTC(2027, 0, 1) - 1)
    expect((yield* run(rate))?.usd).toBeCloseTo(1.16)
    expect((yield* run(rate))?.usd).toBeCloseTo(2.32)
    expect((yield* run())?.usd).toBeUndefined()
    expect(yield* run(rate, false, { source: "provider", usd: 0 })).toMatchObject({ usd: 0, pricing: "provider" })
    expect(
      yield* run({ tariff: { text: { input: { price: 0, cache: { read: 0, write: 0 } }, output: { price: 0 } } } }),
    ).toMatchObject({ usd: 0, pricing: "free" })
    const plan = yield* run(rate, true)
    expect(plan?.equivalent).toBeCloseTo(2.32)
    expect(plan?.usd).toBeUndefined()
    expect(plan?.pricing).toBe("subscription")
    expect(rows[0].spend?.usd).toBeCloseTo(1.16)
  }),
)
