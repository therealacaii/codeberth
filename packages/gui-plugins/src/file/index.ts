import { builtinCatalog } from "@opencode/plugin/gui/builtin"
import { Plugin, Store } from "@opencode/plugin/gui"
import { OpenAppPreferences } from "./apps"
import en from "./i18n/en"

export default Plugin.define({
  stores: {
    // The open-in-app choice. Only the desktop reads it.
    app: Store.global(OpenAppPreferences, { app: "finder" }, "open.app"),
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
