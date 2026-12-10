import { app } from "electron"
import { resolveIdentity, type Channel } from "./identity"

const raw = import.meta.env.OPENCODE_CHANNEL

export const CHANNEL: Channel = raw === "local" || raw === "dev" || raw === "beta" || raw === "prod" ? raw : "dev"

export const VERSION = app.isPackaged ? app.getVersion() : (process.env.OPENCODE_VERSION ?? app.getVersion())

const identity = resolveIdentity(CHANNEL, app.isPackaged)

export const CODEBERTH_PREVIEW = import.meta.env.OPENCODE_CODEBERTH_PREVIEW && app.isPackaged

export const CODEBERTH_SHARED_SERVICE = CODEBERTH_PREVIEW && !process.env.OPENCODE_DESKTOP_TEST_ROOT

export const APP_NAME = CODEBERTH_PREVIEW ? "Codeberth" : identity.appName

export const APP_ID = CODEBERTH_PREVIEW ? "dev.codeberth.preview" : identity.appID

export const APP_USER_MODEL_ID = CODEBERTH_PREVIEW ? APP_ID : identity.appUserModelID
