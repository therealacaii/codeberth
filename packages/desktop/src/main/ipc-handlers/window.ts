import { app, BrowserWindow, shell, systemPreferences } from "electron"
import { Effect } from "effect"
import { WindowRpcs } from "../../shared/ipc-rpc"
import { IpcPortHandoff } from "../ipc-transport"
import { ApplicationLifecycle } from "../lifecycle"
import { Toasts } from "../notifications"
import { privacyStatus, testNotification } from "../notifications/access"
import {
  getPinchZoomEnabled,
  setPinchZoomEnabled,
  setTaskbarBadge,
  setTaskbarProgress,
  setTitlebar,
  setTrafficLightsPosition,
  setWindowThemeReady,
  setZoomLevel,
  updateTitlebar,
} from "../windows"
import { storedZoomLevel } from "../windows/defaults"
import { requestAttention } from "../windows/attention"
import { focusWindow, showWindow } from "../windows/focus"
import { sender } from "./context"

export const windowHandlers = WindowRpcs.toLayer(
  Effect.gen(function* () {
    const handoff = yield* IpcPortHandoff
    const lifecycle = yield* ApplicationLifecycle.Service

    return WindowRpcs.of({
      WindowRequestAttention: (_args, context) =>
        Effect.promise(() => requestAttention(BrowserWindow.fromWebContents(sender(handoff, context)))),
      WindowPrivacyAccess: () =>
        Effect.promise(async () => ({
          ...(await privacyStatus()),
          microphone: systemPreferences.getMediaAccessStatus("microphone"),
          camera: systemPreferences.getMediaAccessStatus("camera"),
          accessibility: process.platform === "darwin" && systemPreferences.isTrustedAccessibilityClient(false),
        })),
      WindowTestNotification: ({ body }) => Effect.promise(() => testNotification(body).catch(() => false)),
      WindowRequestCamera: () =>
        Effect.promise(() => systemPreferences.askForMediaAccess("camera")),
      WindowPrivacySettings: ({ pane }) =>
        Effect.promise(async () => {
          if (process.platform !== "darwin") return false

          const target = {
            disk: "com.apple.preference.security?Privacy_AllFiles",
            apps: "com.apple.preference.security?Privacy_AppBundles",
            accessibility: "com.apple.preference.security?Privacy_Accessibility",
            notifications: "com.apple.Notifications-Settings.extension?id=dev.codeberth.preview",
            microphone: "com.apple.preference.security?Privacy_Microphone",
            camera: "com.apple.preference.security?Privacy_Camera",
            network: "com.apple.preference.security?Privacy_LocalNetwork",
            location: "com.apple.preference.security?Privacy_LocationServices",
          }

          return shell.openExternal(`x-apple.systempreferences:${target[pane]}`).then(
            () => true,
            () => false,
          )
        }),
      WindowRequestMicrophone: () =>
        Effect.promise(() =>
          process.platform === "darwin" ? systemPreferences.askForMediaAccess("microphone") : Promise.resolve(true),
        ),
      WindowSetVoiceCallActive: ({ active }, context) =>
        Effect.sync(() => {
          sender(handoff, context).setBackgroundThrottling(!active)
        }),
      WindowThemeReady: (_args, context) =>
        Effect.sync(() => {
          const win = BrowserWindow.fromWebContents(sender(handoff, context))

          if (!win) throw new Error("Window not found")
          setWindowThemeReady(win)
        }),
      WindowGetFocused: (_args, context) =>
        Effect.sync(() => BrowserWindow.fromWebContents(sender(handoff, context))?.isFocused() ?? false),
      WindowGetFullscreen: (_args, context) =>
        Effect.sync(() => BrowserWindow.fromWebContents(sender(handoff, context))?.isFullScreen() ?? false),
      WindowSetFocus: (_args, context) =>
        Effect.sync(() => focusWindow(BrowserWindow.fromWebContents(sender(handoff, context)), app)),
      WindowShow: (_args, context) =>
        Effect.sync(() => showWindow(BrowserWindow.fromWebContents(sender(handoff, context)))),
      WindowOpenSettings: ({ url }) =>
        Effect.sync(() => {
          lifecycle.openSettingsWindow(url)

          return true
        }),
      WindowGetZoomFactor: (_args, context) => Effect.sync(() => sender(handoff, context).getZoomFactor()),
      WindowSetZoomFactor: ({ factor }, context) =>
        Effect.sync(() => {
          const contents = sender(handoff, context)
          contents.setZoomFactor(factor)
          const win = BrowserWindow.fromWebContents(contents)

          if (win) updateTitlebar(win)
        }),
      WindowGetZoomLevel: () => Effect.sync(storedZoomLevel),
      WindowSetZoomLevel: ({ level }) => Effect.sync(() => setZoomLevel(level)),
      WindowGetPinchZoomEnabled: () => Effect.sync(getPinchZoomEnabled),
      WindowSetPinchZoomEnabled: ({ enabled }) => Effect.sync(() => setPinchZoomEnabled(enabled)),
      WindowSetTitlebar: ({ theme }, context) =>
        Effect.sync(() => {
          const win = BrowserWindow.fromWebContents(sender(handoff, context))

          if (win) setTitlebar(win, theme)
        }),
      WindowSetTrafficLightsPosition: (position, context) =>
        Effect.sync(() => {
          const win = BrowserWindow.fromWebContents(sender(handoff, context))

          if (win) setTrafficLightsPosition(win, position)
        }),
      WindowSetTaskbarBadge: ({ count, description }, context) =>
        Effect.sync(() => {
          const win = BrowserWindow.fromWebContents(sender(handoff, context))

          if (win) setTaskbarBadge(win, count, description)
        }),
      WindowSetTaskbarProgress: ({ mode }, context) =>
        Effect.sync(() => {
          const win = BrowserWindow.fromWebContents(sender(handoff, context))

          if (win) setTaskbarProgress(win, mode)
        }),
      WindowShowToast: ({ tag, ...input }, context) =>
        Effect.sync(() => Toasts.show(sender(handoff, context), tag, input)),
      WindowDismissToast: ({ tag }) => Effect.sync(() => Toasts.dismiss(tag)),
    })
  }),
)
