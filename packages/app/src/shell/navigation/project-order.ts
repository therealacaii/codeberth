import { createMemo } from "solid-js"
import { Schema } from "effect"
import { Persistence } from "@/runtime/persistence/schema"
import { Persist, persisted } from "@/runtime/persistence/storage"

const Keys = Persistence.struct({ keys: Persistence.array(Schema.String) })

export function createProjectOrder() {
  const [pinned, setPinned] = persisted({ ...Persist.global("navigation.project-pins"), sync: true }, Keys, {
    keys: [],
  })

  const [order, setOrder] = persisted({ ...Persist.global("navigation.project-order"), sync: true }, Keys, { keys: [] })
  const pins = createMemo(() => new Set(pinned.keys))
  const positions = createMemo(() => new Map(order.keys.map((id, index) => [id, index])))

  const pin = (key: string, value: boolean) =>
    setPinned("keys", (keys) => (value ? [...new Set([...keys, key])] : keys.filter((item) => item !== key)))

  function move(ids: string[], id: string, target: string, after: boolean) {
    if (id === target || !ids.includes(id) || !ids.includes(target)) return
    const keys = [...new Set([...order.keys, ...ids])].filter((key) => key !== id)
    keys.splice(keys.indexOf(target) + Number(after), 0, id)
    const source = id.slice("project:".length)
    const destination = target.slice("project:".length)

    if (pins().has(source) !== pins().has(destination)) pin(source, pins().has(destination))
    setOrder("keys", keys)
  }

  return { pins, positions, pin, move }
}
