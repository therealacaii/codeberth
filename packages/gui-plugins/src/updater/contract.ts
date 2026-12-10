import { Schema } from "effect"
import { Ipc } from "@opencode/plugin/gui"

/** Desktop updater preferences stored in the main process so they apply before any window opens. */
export const UpdaterPreferences = Ipc.define({
  id: "updater.preferences",
  state: Schema.Struct({
    /** Whether the updater checks for updates on its own, at launch and every 10 minutes. */
    autoCheck: Schema.Boolean,
    /** Whether a downloaded update installs automatically when the app quits. */
    installOnQuit: Schema.Boolean,
    /**
     * macOS only: true when Squirrel.Mac has already staged an update for this quit, which cannot be disarmed
     * mid-session if the user later turns install-on-quit off. Always false on Windows and Linux.
     */
    pendingQuitInstall: Schema.Boolean,
  }),
  methods: {
    /** Turns automatic update checks on or off, and remembers the choice. */
    setAutoCheck: { input: Schema.Boolean },
    /** Turns installing downloaded updates on quit on or off, and remembers the choice. */
    setInstallOnQuit: { input: Schema.Boolean },
  },
})

/** Codeberth's update banner preference, shared by every desktop window. */
export const CodeberthBanner = Ipc.define({
  id: "updater.codeberth-banner",
  state: Schema.Struct({
    /** Versions the user chose to hide, regardless of which window they used. */
    dismissed: Schema.Array(Schema.String),
  }),
  methods: {
    /** Remembers one hidden version without changing the available download. */
    dismiss: { input: Schema.String },
  },
})
