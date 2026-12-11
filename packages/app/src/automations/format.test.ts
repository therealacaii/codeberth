import { expect, test } from "bun:test"
import type { AutomationInfo } from "@opencode/client/promise"
import { pluralCategory, resolveTemplate } from "@opencode/ui/context/i18n"
import { dict } from "@/runtime/i18n/en"
import { triggerLabel, triggerTimeSpan } from "./format"

const english = new Map(Object.entries(dict))

// SAFETY: triggerLabel reads only the language's intl(), t(), and plural() for cron triggers.
const language = {
  intl: () => "en-US",
  t: (key: keyof typeof dict, params: Record<string, string | number> = {}) =>
    resolveTemplate(dict[key], params),
  plural: (key: string, count: number, params: Record<string, string | number> = {}) =>
    resolveTemplate(english.get(`${key}.${pluralCategory("en-US", count)}`) ?? key, { ...params, count }),
} as Parameters<typeof triggerLabel>[1]

// SAFETY: triggerLabel reads only the trigger of a cron automation.
const row = (cron: string) => ({ trigger: { type: "cron", cron, tz: "UTC" }, tz: "UTC" }) as AutomationInfo

const label = (cron: string) => triggerLabel(row(cron), language)

test("labels minute lists that cover the whole hour as an interval", () => {
  expect(label("0,15,30,45 * * * *")).toBe("Every 15 minutes")
  expect(label("*/5 * * * *")).toBe("Every 5 minutes")
  expect(label("0,30 * * * *")).toBe("Every 30 minutes")
})

test("labels evenly spaced hours with the minute of the hour", () => {
  expect(label("15 */2 * * *")).toBe("Every 2 hours at :15")
})

test("isolates an Arabic clock time from the surrounding schedule label", () => {
  expect(triggerTimeSpan(row("30 9 * * 1-5"), "أيام العمل عند ٩:٣٠ ص")).toEqual({
    before: "أيام العمل عند ",
    time: "٩:٣٠",
    after: " ص",
  })
})

test("formats the stored interval in the selected language and preserves the English label", () => {
  // SAFETY: triggerLabel reads only the trigger of an interval automation.
  const interval = { trigger: { type: "every", every: "1 hour" } } as AutomationInfo

  // SAFETY: this test changes only the locale and the interval label read by triggerLabel.
  const german = {
    ...language,
    intl: () => "de-DE",
    t: (_key: string, params: Record<string, string>) => resolveTemplate("Intervall: {{interval}}", params),
  } as Parameters<typeof triggerLabel>[1]

  expect(triggerLabel(interval, language)).toBe("Every hour")
  expect(triggerLabel(interval, german)).toBe("Intervall: 1 Stunde")
})

test("keeps the cron text when evenly spaced minutes skip part of the hour", () => {
  expect(label("0,15,30 * * * *")).toBe("0,15,30 * * * *")
  expect(label("0,20 * * * *")).toBe("0,20 * * * *")
})
