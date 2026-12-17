import { Plugin } from "@opencode/plugin/gui"
import { Schema } from "effect"
import { builtinCatalog, BuiltinStore } from "@opencode/plugin/gui/builtin"
import en from "@opencode/util/usage-i18n/en"
import { Preferences } from "./alerts-machine"

export default Plugin.define({
  stores: {
    alerts: BuiltinStore.shared(Preferences, { enabled: [], thresholds: [20, 10, 5], minutes: 15 }),
    updates: BuiltinStore.shared(Schema.Struct({ minutes: Schema.Literals([-2, -1, 0, 1, 5, 15, 30]) }), {
      minutes: 0,
    }),
    pins: BuiltinStore.shared(Schema.Struct({ ids: Schema.Array(Schema.String) }), { ids: [] }),
    rows: BuiltinStore.shared(
      Schema.Struct({
        order: Schema.Array(Schema.String),
        hidden: Schema.Array(Schema.String),
        bare: Schema.Boolean,
        decimals: Schema.Int.check(Schema.isBetween({ minimum: -1, maximum: 4 })),
        spaced: Schema.Boolean,
        single: Schema.optional(Schema.Boolean),
        detailed: Schema.optional(Schema.Boolean),
        projection: Schema.optional(Schema.Boolean),
      }),
      { order: [], hidden: [], bare: false, decimals: -1, spaced: true },
    ),
    display: BuiltinStore.shared(
      Schema.Struct({
        order: Schema.Array(Schema.String),
        hidden: Schema.Array(Schema.String),
        compact: Schema.Boolean,
        percent: Schema.Boolean,
        used: Schema.Boolean,
        group: Schema.Boolean,
        mutedRates: Schema.optional(Schema.Array(Schema.String)),
        imported: Schema.optional(Schema.Boolean),
        zenMonthly: Schema.optional(Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0))),
        completed: Schema.optional(Schema.Array(Schema.String)),
      }),
      { order: [], hidden: [], compact: false, percent: false, used: false, group: false },
    ),
  },
  i18n: builtinCatalog({
    en,
    ar: () => import("@opencode/util/usage-i18n/ar"),
    de: () => import("@opencode/util/usage-i18n/de"),
    es: () => import("@opencode/util/usage-i18n/es"),
    fr: () => import("@opencode/util/usage-i18n/fr"),
    hi: () => import("@opencode/util/usage-i18n/hi"),
    it: () => import("@opencode/util/usage-i18n/it"),
    ja: () => import("@opencode/util/usage-i18n/ja"),
    ko: () => import("@opencode/util/usage-i18n/ko"),
    ru: () => import("@opencode/util/usage-i18n/ru"),
    tr: () => import("@opencode/util/usage-i18n/tr"),
    uk: () => import("@opencode/util/usage-i18n/uk"),
    zh: () => import("@opencode/util/usage-i18n/zh"),
    zht: () => import("@opencode/util/usage-i18n/zht"),
  }),
})
