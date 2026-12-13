import { Plugin, Store } from "@opencode/plugin/gui"
import { builtinCatalog } from "@opencode/plugin/gui/builtin"
import { Schema } from "effect"
import en from "./i18n/en"

export default Plugin.define({
  os: ["macos"],
  stores: {
    device: Store.session(Schema.Struct({ id: Schema.String, runtime: Schema.optional(Schema.String) }), { id: "" }),
  },
  i18n: builtinCatalog({
    en,
    ru: () => import("./i18n/ru"),
    es: () => import("./i18n/es"),
    fr: () => import("./i18n/fr"),
    de: () => import("./i18n/de"),
    it: () => import("./i18n/it"),
    zh: () => import("./i18n/zh"),
    zht: () => import("./i18n/zht"),
    ja: () => import("./i18n/ja"),
    ko: () => import("./i18n/ko"),
    ar: () => import("./i18n/ar"),
    hi: () => import("./i18n/hi"),
    tr: () => import("./i18n/tr"),
    uk: () => import("./i18n/uk"),
  }),
})
