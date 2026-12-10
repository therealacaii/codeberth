import { useParams } from "@solidjs/router"
import { createContext, useContext, type Accessor } from "solid-js"

export const SessionPaneContext = createContext<{
  params: { id: string; serverKey: string }
  active: Accessor<boolean>
  contains: (target: EventTarget | null) => boolean
}>()

export function useSessionPane() {
  return useContext(SessionPaneContext)
}

export function useSessionParams() {
  return useSessionPane()?.params ?? useParams<{ id: string; serverKey: string }>()
}
