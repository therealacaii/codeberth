import { Plugin, Store } from "@opencode/plugin/gui"
import { builtinCatalog } from "@opencode/plugin/gui/builtin"
import { Schema } from "effect"
import en from "./i18n/en"

export default Plugin.define({
  os: ["macos"],
  stores: {
    device: Store.session(Schema.Struct({ id: Schema.String, runtime: Schema.optional(Schema.String) }), { id: "" }),
  },
  i18n: builtinCatalog({ en, ru: () => import("./i18n/ru") }),
})
