import { createStore } from "solid-js/store"
import { RecentViewMenu } from "./recent-view-menu"
import { DEFAULT_RECENT_VIEW } from "./recent-view"

function RecentMenu() {
  const [view, setView] = createStore({ ...DEFAULT_RECENT_VIEW })

  return <RecentViewMenu view={view} servers={2} onChange={(next) => setView(next)} onViewAll={() => undefined} />
}

export default {
  title: "OpenCode/Session/Recent view menu",
  id: "recent-view-menu",
  render: () => <RecentMenu />,
}

export const Default = {}
