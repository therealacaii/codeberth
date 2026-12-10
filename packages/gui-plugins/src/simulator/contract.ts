import { Ipc } from "@opencode/plugin/gui"
import { Schema } from "effect"

import { Gesture } from "./action"

const UUID = Schema.String.check(Schema.isPattern(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i))

const Binding = Schema.Struct({ binding: UUID })

const VideoFrame = Schema.Struct({ ...Binding.fields, sequence: Schema.Int })

export const Device = Schema.Struct({
  id: UUID,
  name: Schema.String,
  runtime: Schema.String,
  booted: Schema.Boolean,
})

export type Device = typeof Device.Type

export const Inventory = Schema.Union([
  Schema.Struct({ status: Schema.Literals(["missingTools", "missingXcode", "unavailable"]) }),
  Schema.Struct({ status: Schema.Literal("ready"), devices: Schema.Array(Device) }),
])

export const IOSVersionPattern = /^\d{1,3}\.\d{1,3}(?:\.\d{1,3})?$/

export const RuntimeDownload = Schema.Union([
  Schema.Struct({
    status: Schema.Literals([
      "idle",
      "downloading",
      "installing",
      "cancelling",
      "cancelled",
      "downloadFailed",
      "installFailed",
    ]),
  }),
  Schema.Struct({ status: Schema.Literal("installed"), runtime: Schema.String }),
])

export const Simulator = Ipc.define({
  id: "simulator.preview",
  state: RuntimeDownload,
  methods: {
    list: { output: Inventory },
    openXcodeStore: {},
    installTools: {},
    downloadRuntime: {
      input: Schema.Struct({ version: Schema.optional(Schema.String.check(Schema.isPattern(IOSVersionPattern))) }),
      output: Schema.Boolean,
    },
    cancelRuntimeDownload: {},
    boot: { input: Schema.Struct({ device: UUID }) },
    bind: {
      input: Schema.Struct({
        ...Binding.fields,
        session: Schema.String.check(Schema.isStartingWith("ses")),
        device: UUID,
        directory: Schema.String,
      }),
    },
    show: { input: Schema.Struct({ ...Binding.fields, visible: Schema.Boolean }) },
    frameConsumed: { input: VideoFrame },
    grant: { input: Schema.Struct({ ...Binding.fields, allowed: Schema.Boolean }), output: Schema.Boolean },
    gesture: { input: Schema.Struct({ ...Binding.fields, gesture: Gesture }) },
    close: { input: Binding },
  },
  events: {
    frame: Schema.Struct({ ...VideoFrame.fields, jpeg: Schema.String }),
    stopped: Binding,
    launched: Binding,
  },
})
