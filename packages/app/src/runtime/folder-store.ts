import { Schema } from "effect"
import { createMemo } from "solid-js"
import { produce } from "solid-js/store"
import { ChatFolder } from "@opencode/schema/chat-folder"
import type { ExperimentalSessionQuestionInput } from "@opencode/client/promise"
import { Persistence } from "./persistence/schema"
import { Persist, persisted } from "./persistence/storage"
import type { ServerApi } from "./server/api"
import { TAB_GROUP_COLORS } from "@/shell/titlebar/tab-groups"
import { createWorkStore, WorkPreferences } from "./work"

const Note = Persistence.struct({
  id: Schema.String,
  text: Schema.String,
  source: Schema.String,
  created: Schema.Number,
})

const Settings = Persistence.struct({
  work: Persistence.optional(WorkPreferences),
  instructions: Schema.String,
  goal: Schema.String,
  notes: Persistence.array(Note),
  materials: Persistence.array(Schema.String),
  disabled: Persistence.array(Schema.String),
  model: Persistence.optional(Persistence.struct({ providerID: Schema.String, id: Schema.String })),
  agent: Persistence.optional(Schema.String),
  profile: Persistence.optional(Schema.Literals(["economy", "balanced", "continuous", "manual", "custom"])),
})

export type FolderSettings = typeof Settings.Type

export type FolderNote = typeof Note.Type

export function included(value: FolderSettings) {
  const enabled = (name: string) => !value.disabled.includes(name)

  return {
    instructions: (enabled("instructions") && value.instructions.trim()) || undefined,
    goal: (enabled("goal") && value.goal.trim()) || undefined,
    memory: (enabled("memory") && value.notes.map((note) => note.text).join("\n")) || undefined,
    materials: (enabled("materials") && value.materials.join("\n")) || undefined,
    profile: value.profile,
  }
}

export const initialFolder = (): FolderSettings => ({
  instructions: "",
  goal: "",
  notes: [],
  materials: [],
  disabled: [],
})

const Folder = Persistence.struct({
  color: Persistence.optional(Schema.Literals(TAB_GROUP_COLORS)),
  pinned: Persistence.optional(Schema.Boolean),
  id: Schema.String,
  project: Schema.String,
  name: Schema.String,
  members: Persistence.array(Schema.String),
  archived: Persistence.array(Persistence.struct({ id: Schema.String, title: Schema.String })),
  settings: Persistence.optional(Settings),
})

export function createFolderStore(projectFor: (server: string, id: string) => string | undefined) {
  const work = createWorkStore()

  const [store, update, , ready] = persisted(
    { ...Persist.global("navigation.chat-folders"), sync: true },
    Persistence.struct({ folders: Persistence.array(Folder) }),
    { folders: [] },
  )

  const index = createMemo(() => {
    const map = new Map<string, typeof Folder.Type>()

    for (const folder of store.folders) {
      const server = folder.project.split("\0")[0]

      for (const id of folder.members) map.set(`${server}\0${id}`, folder)
    }

    return map
  })

  const find = (server: string, id: string) => index().get(`${server}\0${id}`)

  const snapshot = (server: string, id: string): ExperimentalSessionQuestionInput["folder"] => {
    const folder = find(server, id)
    const value = folder?.settings

    if (!folder || !value) return
    const body = included(value)

    if (!Object.values(body).some(Boolean)) return

    return {
      projectID: folder.project.slice(server.length + 1),
      ...body,
    }
  }

  const move = (project: string, id: string, target?: string) => {
    if (
      target &&
      !store.folders.some((folder) => folder.project === project && folder.id === target && !folder.archived.length)
    )
      return false

    update(
      "folders",
      produce((folders) => {
        for (const folder of folders) {
          if (folder.project !== project) continue

          if (folder.members.includes(id)) folder.members = folder.members.filter((member) => member !== id)

          if (folder.archived.some((item) => item.id === id))
            folder.archived = folder.archived.filter((item) => item.id !== id)

          if (folder.id === target) folder.members.push(id)
        }
      }),
    )

    return true
  }

  const listen = (api: ServerApi, server: string) => {
    const rpc = api.rpc(ChatFolder.Definition)

    return rpc.events.on("requested", async ({ data }) => {
      await ready.promise
      const requestID = data.requestID
      const options = { location: { directory: data.directory }, signal: AbortSignal.timeout(12000) }

      // Only one window may create the session.
      if (!(await rpc.claim({ requestID }, options).catch(() => false))) return
      const project = `${server}\0${data.projectID}`
      const source = find(server, data.source)

      const matches = store.folders.filter(
        (folder) =>
          folder.project === project &&
          !folder.archived.length &&
          (data.folder ? folder.name === data.folder : folder.id === source?.id),
      )

      const complete = (result: typeof ChatFolder.Result.Type) =>
        rpc.complete({ requestID, result }, options).then(
          () => undefined,
          () => undefined,
        )

      if (matches.length !== 1) return complete({ type: matches.length ? "ambiguous" : "missing" })
      const folder = matches[0]

      const id =
        data.action.type === "move"
          ? data.action.sessionID
          : await api.session
              .create(
                {
                  title: data.action.title,
                  location: options.location,
                  agent: folder.settings?.agent,
                  model: folder.settings?.model,
                },
                { signal: options.signal },
              )
              .then(
                (session) => session.id,
                () => undefined,
              )

      if (!id) return complete({ type: "failed" })

      if (find(server, id)?.id !== folder.id && !move(project, id, folder.id))
        return complete({ type: "failed", sessionID: id })

      return complete({ type: "placed", sessionID: id, folder: folder.name })
    })
  }

  const searchScope = (server: string, project: string, id: string) => {
    const folder = id ? store.folders.find((item) => item.id === id) : undefined
    const key = folder?.project ?? project

    if (id && !folder) return

    if (key && !key.startsWith(`${server}\0`)) return

    return { projectID: key ? key.slice(server.length + 1) : undefined, sessionIDs: folder?.members.slice() }
  }

  const scope = (server: string, id: string) => {
    const folder = find(server, id)
    const project = projectFor(server, id)

    return {
      chat: `${server}\0${id}`,
      folder: folder?.settings?.work,
      project: folder?.project ?? (project && `${server}\0${project}`),
    }
  }

  return { store, update, ready, find, snapshot, move, listen, searchScope, work, scope }
}

export type FolderStore = ReturnType<typeof createFolderStore>

export function withFolders(api: ServerApi, folders: FolderStore, server: string): ServerApi {
  const context = async (id: string) => {
    await folders.ready.promise

    return folders.snapshot(server, id)
  }

  return {
    ...api,
    session: {
      ...api.session,
      fork: async (input, options) => {
        // A partial fork can predate approval. Only a full fork inherits the agreed plan.
        if (input.before) return api.session.fork(input, options)
        await Promise.all([folders.ready.promise, folders.work.ready.promise])
        const plan = folders.work.snapshot(folders.scope(server, input.sessionID)).approved
        const session = await api.session.fork(input, options)

        if (plan) folders.work.approve(folders.scope(server, session.id).chat, plan)

        return session
      },
      prompt: async (input, options) => {
        const [folder] = await Promise.all([context(input.sessionID), folders.work.ready.promise])
        const work = folders.work.snapshot(folders.scope(server, input.sessionID))

        return api.session.prompt({ ...input, experimental: { ...input.experimental, folder, work } }, options)
      },
      generate: async (input, options) => {
        const folder = await context(input.sessionID)

        return api.session.generate(folder ? { ...input, experimental: { folder } } : input, options)
      },
    },
    experimental: {
      ...api.experimental,
      session: {
        ...api.experimental.session,
        question: async (input, options) =>
          api.experimental.session.question(
            input.history === false ? input : { ...input, folder: await context(input.sessionID) },
            options,
          ),
      },
      usage: {
        ...api.experimental.usage,
        strategies: async (input, options) => {
          const folder = input.sessionID ? await context(input.sessionID) : undefined

          return api.experimental.usage.strategies({ ...input, folderProfile: folder?.profile ?? null }, options)
        },
      },
    },
  }
}
