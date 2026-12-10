import { Schema } from "effect"

const Fraction = Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 1 }))

const Point = Schema.Struct({ x: Fraction, y: Fraction })

export const Gesture = Schema.Union([
  Schema.Struct({ type: Schema.Literal("tap"), at: Point }),
  Schema.Struct({ type: Schema.Literal("swipe"), from: Point, to: Point }),
])

export type Gesture = typeof Gesture.Type

export const SimulatorAction = Schema.Union([
  Gesture,
  Schema.Struct({
    type: Schema.Literal("launch"),
    bundle: Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9][a-zA-Z0-9.-]{0,255}$/)),
  }),
  Schema.Struct({ type: Schema.Literals(["home", "screenshot"]) }),
  Schema.Struct({ type: Schema.Literal("install"), path: Schema.String.check(Schema.isMaxLength(4096)) }),
])

export type SimulatorAction = typeof SimulatorAction.Type
