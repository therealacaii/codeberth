import { createMemo, createSignal, For, type JSX } from "solid-js"
import { useSettings } from "@/settings/model"
import { type State, transition, view } from "./rail-machine"

export function ActionRail(props: { actions: Record<string, () => JSX.Element>; hidden: string[] }) {
  const settings = useSettings().appearance

  const order = createMemo(() => {
    const ids = Object.keys(props.actions)

    return [...new Set([...settings.railOrder(), ...ids])].filter((id) => ids.includes(id))
  })

  const visible = createMemo(() => order().filter((id) => !props.hidden.includes(id)))

  function move(from: string, to: string) {
    const items = visible().slice()

    if (from === to || !items.includes(from) || !items.includes(to)) return
    items.splice(items.indexOf(to), 0, ...items.splice(items.indexOf(from), 1))
    settings.setRailOrder(order().map((id) => (props.hidden.includes(id) ? id : items.shift()!)))
  }

  return (
    <SortableRail ids={visible()} move={move}>
      {(id) => props.actions[id]()}
    </SortableRail>
  )
}

export function SortableRail(props: {
  ids: string[]
  move: (from: string, to: string) => void
  children: (id: string) => JSX.Element
}) {
  const [state, set] = createSignal<State>({ type: "idle" })
  const drag = createMemo(() => view(state()))

  return (
    <For each={props.ids}>
      {(id, index) => (
        <div
          draggable="true"
          class="flex shrink-0 cursor-grab rounded-lg"
          classList={{
            "opacity-50": drag().from === id,
            "bg-v2-surface-surface-raised ring-1 ring-current": drag().over === id && drag().from !== id,
          }}
          onDragStart={(event) => {
            if (!event.dataTransfer) return
            event.dataTransfer.effectAllowed = "move"
            event.dataTransfer.setData("application/x-codeberth-action", "move")
            set(transition(state(), { type: "start", id }))
          }}
          onDragOver={(event) => {
            if (!drag().from) return
            event.preventDefault()
            set(transition(state(), { type: "over", id }))
          }}
          onDragEnd={() => set(transition(state(), { type: "end" }))}
          onDrop={(event) => {
            const from = drag().from

            if (!from) return
            event.preventDefault()
            set(transition(state(), { type: "end" }))
            props.move(from, id)
          }}
          onKeyDown={(event) => {
            if (!event.altKey || !["ArrowUp", "ArrowDown"].includes(event.key)) return
            event.preventDefault()
            event.stopPropagation()
            const target = props.ids[index() + (event.key === "ArrowUp" ? -1 : 1)]

            if (!target) return
            props.move(id, target)
            event.currentTarget.querySelector("button")?.focus({ preventScroll: true })
          }}
        >
          {props.children(id)}
        </div>
      )}
    </For>
  )
}
