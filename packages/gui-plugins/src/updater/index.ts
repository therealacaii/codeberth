import { builtinCatalog } from "@opencode/plugin/gui/builtin"
import { Schema } from "effect"
import { Plugin, Store } from "@opencode/plugin/gui"
import { BuiltinStore } from "@opencode/plugin/gui/builtin"
import en from "./i18n/en"

const ReleaseNotes = Schema.Struct({ enabled: Schema.Boolean })

const Seen = Schema.Struct({ version: Schema.optional(Schema.String) })

export default Plugin.define({
  stores: {
    // Whether What's New shows after an update; stored before in the app settings.
    releaseNotes: BuiltinStore.global(
      ReleaseNotes,
      { enabled: true },
      {
        key: "settings.v3",
        pick: (value: { general?: { releaseNotes?: unknown } } | null) => {
          const enabled = value?.general?.releaseNotes

          return enabled === undefined ? undefined : { enabled }
        },
      },
    ),
    // The version whose What's New was last shown or skipped; stored before under the app's own key.
    seen: Store.global(Seen, {}, "highlights.v1"),
  },
  i18n: builtinCatalog({
    en,
    ar: () => import("./i18n/ar"),
    de: () => import("./i18n/de"),
    es: () => import("./i18n/es"),
    fr: () => import("./i18n/fr"),
    hi: () => import("./i18n/hi"),
    it: () => import("./i18n/it"),
    ja: () => import("./i18n/ja"),
    ko: () => import("./i18n/ko"),
    ru: () => import("./i18n/ru"),
    tr: () => import("./i18n/tr"),
    uk: () => import("./i18n/uk"),
    zh: () => import("./i18n/zh"),
    zht: () => import("./i18n/zht"),
  }),
})
