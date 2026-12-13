import { describe, expect, test } from "bun:test"
import { DESKTOP_NATIVE_LOCALES, DESKTOP_NATIVE_LOCALE_TAGS } from "./desktop-native"
import english from "./en"
import { localizedListParts, richTemplateParts } from "./language"

describe("rich translations", () => {
  test("lets the translated phrase position a rich slot", () => {
    const names = { type: "names" }
    expect(richTemplateParts("Written by {{names}}", { names })).toEqual(["Written by ", names])
    expect(richTemplateParts("{{names}} tarafından yazıldı", { names })).toEqual([names, " tarafından yazıldı"])
  })

  test("keeps list elements intact while localizing punctuation", () => {
    const items = [{ id: 1 }, { id: 2 }, { id: 3 }]
    // oxlint-disable-next-line anti-slop/no-runtime-typeof -- the check is that no element was stringified
    expect(localizedListParts("en", items).filter((part) => typeof part !== "string")).toEqual(items)
  })
})

describe("dictionaries", () => {
  test("keep navigation, settings, automations, and usage available in every locale", async () => {
    const source = Object.entries(english).filter(
      ([key, value]) =>
        value.trim() &&
        (key.startsWith("settings.") ||
          key.startsWith("navigation.") ||
          key.startsWith("automations.") ||
          key.startsWith("session.copy") ||
          key.startsWith("session.work.") ||
          key.startsWith("session.checks.") ||
          key.startsWith("quota.reset.") ||
          key.startsWith("quota.strategy.") ||
          key.startsWith("usage.")),
    )

    const pluralSources = source.flatMap(([key, text]) =>
      key.endsWith(".other") && text.includes("{{count}}") ? [[key.slice(0, -6), text] as const] : [],
    )

    const parameters = (text: string) =>
      new Set(Array.from(text.matchAll(/\{\{\s*([\w.-]+)\s*\}\}/g), (match) => match[1]))

    const issues = await Promise.all(
      DESKTOP_NATIVE_LOCALES.map(async (locale) => {
        const module = await import(`./${locale}`)
        const dictionary = new Map(Object.entries<string>(module.dict))
        const categories = new Intl.PluralRules(DESKTOP_NATIVE_LOCALE_TAGS[locale]).resolvedOptions().pluralCategories
        const additionalForms = categories.filter((category) => category !== "one" && category !== "other")

        const pluralForms = pluralSources.flatMap(([base, text]) =>
          additionalForms.map((category) => [`${base}.${category}`, text] as const),
        )

        return [...source, ...pluralForms].flatMap(([key, text]) => {
          const translated = dictionary.get(key)

          if (!translated?.trim()) return [`${locale}: ${key} is missing`]

          if (!parameters(text).symmetricDifference(parameters(translated)).size) return []

          return [`${locale}: ${key} has different parameters`]
        })
      }),
    )

    expect(issues.flat()).toEqual([])
  })

  test("are flat string maps in every locale", async () => {
    const modules = await Promise.all(
      DESKTOP_NATIVE_LOCALES.flatMap((locale) => [
        import(`./${locale}`),
        import(`../../../../ui/src/i18n/${locale}`),
      ]),
    )

    const nested = modules.flatMap((module) =>
      // oxlint-disable-next-line anti-slop/no-runtime-typeof -- the check is that no value is nested
      Object.entries<unknown>(module.dict).filter(([, value]) => typeof value !== "string"),
    )

    expect(nested).toEqual([])
  })
})
