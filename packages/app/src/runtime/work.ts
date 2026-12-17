import { Schema } from "effect"
import { reconcile } from "solid-js/store"
import { Persistence } from "./persistence/schema"
import { Persist, persisted } from "./persistence/storage"

export const features = ["plan", "tasks", "artifacts"] as const

export const modes = ["off", "auto", "always"] as const

const mode = Persistence.optional(Schema.Literals(modes))

export const WorkPreferences = Persistence.struct({ plan: mode, tasks: mode, artifacts: mode })

export type WorkPreferences = typeof WorkPreferences.Type

export type WorkScope = {
  project?: string
  folder?: WorkPreferences
  chat?: string
}

export function createWorkStore() {
  const [store, set, , ready] = persisted(
    { ...Persist.global("session.work"), sync: true },
    Persistence.struct({
      modes: Persistence.record(WorkPreferences),
      plans: Persistence.record(Schema.String),
    }),
    { modes: {}, plans: {} },
  )

  const key = (scope: WorkScope) =>
    scope.chat ? `chat:${scope.chat}` : scope.project ? `project:${scope.project}` : "global"

  const get = (scope: WorkScope) => store.modes[key(scope)]

  const resolve = (scope: WorkScope, feature: (typeof features)[number]) => {
    const chat = scope.chat && get(scope)?.[feature]

    if (chat) return { value: chat, source: "session.tab.session" } as const
    const folder = scope.folder?.[feature]

    if (folder) return { value: folder, source: "deepLink.open.folder" } as const
    const project = scope.project && get({ project: scope.project })?.[feature]

    if (project) return { value: project, source: "command.category.project" } as const

    return { value: get({})?.[feature] ?? "auto", source: "settings.memory.global" } as const
  }

  return {
    ready,
    get,
    resolve,
    update: (scope: WorkScope, value: WorkPreferences) => set("modes", key(scope), reconcile(value)),
    approved: (chat: string) => store.plans[chat],
    approve: (chat: string, value: string) => set("plans", chat, value),
    snapshot(scope: WorkScope) {
      const plan = resolve(scope, "plan").value

      return {
        plan,
        tasks: resolve(scope, "tasks").value,
        artifacts: resolve(scope, "artifacts").value,
        approved: plan !== "off" && scope.chat ? store.plans[scope.chat] || undefined : undefined,
      }
    },
  }
}
