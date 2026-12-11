import { Plugin } from "@opencode/plugin/gui"
import { builtinCatalog } from "@opencode/plugin/gui/builtin"
import en from "./i18n/en"
import active from "./icons/active.svg?raw"
import complete from "./icons/complete.svg?raw"
import paused from "./icons/paused.svg?raw"

// The pill's glyph of each goal status. Each is framed to its 14px ring, the size of a pill's icon, so it draws at
// full size there.
export default Plugin.define({
  icons: { active, paused, complete },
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
