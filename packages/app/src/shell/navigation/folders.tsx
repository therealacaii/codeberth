import { createSignal, For, Show } from "solid-js"
import { produce } from "solid-js/store"
import { Button } from "@opencode/ui/button"
import { useDialog } from "@opencode/ui/context/dialog"
import { Dialog, DialogFooter, DialogHeader, DialogTitleGroup } from "@opencode/ui/dialog"
import { Menu } from "@opencode/ui/menu"
import { uuid } from "@opencode/util/uuid"
import { useLanguage } from "@/runtime/i18n/language"
import { useGlobal } from "@/runtime/server/runtime"
import { ServerConnection, useServers } from "@/runtime/server/registry"
import { showToast } from "@/shell/notifications/toast"
import { createProjectSessionActions } from "@/shell/tabs/project-sessions"
import { GROUP_COLORS, navigationKey, type ChatFolder, type SectionHeading, type SessionRow } from "./model"
import { GroupSquare } from "@/shell/titlebar/pinned-area"
import type { NavigationSource } from "./source"
import { FolderDialog } from "./folder-dialog"
import { included, initialFolder } from "@/runtime/folder-store"

type Target = Extract<SectionHeading, { type: "folder" | "project" }>

export function createChatFolders(source: NavigationSource, expand: (project: string, id?: string) => void) {
  const language = useLanguage()
  const dialog = useDialog()
  const global = useGlobal()
  const servers = useServers()
  const projects = createProjectSessionActions()

  const { store, update } = global.folders

  const list = (project?: string) =>
    store.folders
      .filter((folder) => !project || folder.project === project)
      .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned))

  const peers = (folder: ChatFolder) => list(folder.project).filter((item) => !!item.pinned === !!folder.pinned)
  let dragged: SessionRow | undefined

  const move = (project: string, id: string, target?: string) => {
    if (target && !list(project).some((folder) => folder.id === target && !folder.archived.length)) return
    const previous = list(project).find((folder) => folder.members.includes(id))
    const next = list(project).find((folder) => folder.id === target)
    const before = included(previous?.settings ?? initialFolder())
    const after = included(next?.settings ?? initialFolder())

    if (previous?.id === target) return

    update(
      "folders",
      produce((folders) => {
        for (const folder of folders) {
          if (folder.project !== project) continue
          folder.members = folder.members.filter((member) => member !== id)
          folder.archived = folder.archived.filter((item) => item.id !== id)

          if (folder.id === target) folder.members.push(id)
        }
      }),
    )

    if (target) expand(project, target)

    const changes = (["instructions", "memory", "materials", "goal", "profile"] as const)
      .values()
      .filter((key) => before[key] !== after[key])
      .map((key) => language.t(key === "profile" ? "quota.strategy.profile" : `folders.${key}`))
      .toArray()

    if (changes.length) {
      const root = language.t("command.category.project")
      showToast({
        title: `${previous?.name ?? root} → ${next?.name ?? root}`,
        description: `${changes.join(" · ")}. ${language.t("folders.moved")}`,
      })
    }
  }

  const edit = (project: string, folder?: ChatFolder, member?: string) => {
    const [name, setName] = createSignal(folder?.name ?? "")
    const duplicate = () => list(project).some((item) => item.id !== folder?.id && item.name === name().trim())
    const title = language.t(folder ? "common.rename" : "folders.new")

    void dialog.show(() => (
      <Dialog fit>
        <DialogHeader>
          <DialogTitleGroup title={title} />
        </DialogHeader>
        <form
          onSubmit={(event) => {
            event.preventDefault()

            if (!name().trim() || duplicate()) return
            const id = folder?.id ?? uuid()

            if (folder) update("folders", (item) => item.id === id, "name", name().trim())

            if (!folder) {
              update("folders", (items) => [{ project, id, name: name().trim(), members: [], archived: [] }, ...items])
              expand(project, id)
            }

            if (member) move(project, member, id)
            dialog.close()
          }}
        >
          <div class="px-5 py-3">
            <input
              autofocus
              aria-label={title}
              maxlength={96}
              class="w-full rounded-md border p-2"
              value={name()}
              onInput={(event) => setName(event.currentTarget.value)}
            />
            <Show when={duplicate()}>
              <p role="alert">{language.t("folders.duplicate")}</p>
            </Show>
          </div>
          <DialogFooter>
            <Button type="button" variant="neutral" onClick={() => dialog.close()}>
              {language.t("common.cancel")}
            </Button>
            <Button type="submit" variant="contrast" disabled={!name().trim() || duplicate()}>
              {language.t("common.save")}
            </Button>
          </DialogFooter>
        </form>
      </Dialog>
    ))
  }

  const create = async (target: Extract<Target, { type: "folder" }>) => {
    const ctx = global.serverCtx(target.server)
    const connection = servers.visible.find((item) => ServerConnection.key(item) === target.server)
    const directory = ctx?.projects.list().find((item) => item.id === target.projectID)?.worktree

    if (!ctx || !directory || !connection) return
    const settings = target.folder.settings

    const session = await ctx.sdk.api.session
      .create({ location: { directory }, agent: settings?.agent, model: settings?.model })
      .catch(() => undefined)

    if (!session) return showToast({ title: language.t("prompt.toast.sessionCreateFailed.title") })
    move(target.folder.project, session.id, target.folder.id)
    projects.openProjectSession(connection, directory, session)
  }

  const reorder = (id: string, target: ChatFolder, after: boolean) => {
    const siblings = peers(target)
    const source = siblings.find((item) => item.id === id)

    if (!source || id === target.id) return
    const ordered = siblings.filter((item) => item.id !== id)
    const index = ordered.findIndex((item) => item.id === target.id)

    if (index < 0) return
    ordered.splice(index + Number(after), 0, source)
    let position = 0
    update("folders", (items) =>
      items.map((item) =>
        item.project === target.project && !!item.pinned === !!target.pinned ? ordered[position++] : item,
      ),
    )
  }

  const step = (folder: ChatFolder, delta: number) => {
    const siblings = peers(folder)
    const next = siblings[siblings.findIndex((item) => item.id === folder.id) + delta]

    if (next) reorder(folder.id, next, delta > 0)
  }

  const remove = (folder: ChatFolder) => {
    void dialog.show(() => (
      <Dialog fit>
        <DialogHeader>
          <DialogTitleGroup
            title={`${language.t("common.delete")}: ${folder.name}`}
            description={language.t("folders.remove")}
          />
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="neutral" autofocus onClick={() => dialog.close()}>
            {language.t("common.cancel")}
          </Button>
          <Button
            type="button"
            variant="contrast"
            onClick={() => {
              update("folders", (items) => items.filter((item) => item.id !== folder.id || item.archived.length))
              dialog.close()
            }}
          >
            {language.t("common.delete")}
          </Button>
        </DialogFooter>
      </Dialog>
    ))
  }

  const archive = (target: Extract<Target, { type: "folder" }>) => {
    const folder = target.folder
    const restore = folder.archived.length > 0

    const items = restore
      ? [...folder.archived]
      : source
          .sessions()
          .filter(
            (s) =>
              s.server === target.server &&
              s.projectID === target.projectID &&
              !s.archived &&
              folder.members.includes(s.id),
          )
          .map((s) => ({ id: s.id, title: s.title }))

    const action = language.t(restore ? "navigation.rowAction.undo.archive" : "common.archive")
    const dialogID = uuid()
    const [busy, setBusy] = createSignal(false)

    const apply = async () => {
      const api = global.serverCtx(target.server)?.sdk.api

      if (!api || busy()) return
      setBusy(true)

      const results = await Promise.all(
        items.map(async (item) => {
          const info = await api.session.get({ sessionID: item.id }).catch(() => undefined)

          if (!info || info.projectID !== target.projectID || info.parentID) return false

          if (info.time.archived && !restore) return false

          const changed =
            restore && !info.time.archived
              ? true
              : await api.session.update({ sessionID: item.id, archived: !restore }).then(
                  () => true,
                  () => false,
                )

          if (!changed) return false
          update(
            "folders",
            (f) => f.id === folder.id,
            "archived",
            (saved) => (restore ? saved.filter((entry) => entry.id !== item.id) : [...saved, item]),
          )

          return true
        }),
      )

      if (results.includes(false)) showToast({ title: language.t("error.page.title.status") })

      if (restore) expand(folder.project, folder.id)

      dialog.close(dialogID)
    }

    void dialog.show(
      () => (
        <Dialog fit>
          <DialogHeader>
            <DialogTitleGroup title={`${action}: ${folder.name}`} />
          </DialogHeader>
          <ul class="max-h-64 overflow-auto px-5 py-2">
            <For each={items}>{(item) => <li class="break-words">{item.title}</li>}</For>
          </ul>
          <DialogFooter>
            <Button type="button" variant="neutral" autofocus disabled={busy()} onClick={() => dialog.close()}>
              {language.t("common.cancel")}
            </Button>
            <Button type="button" variant="contrast" disabled={busy() || !items.length} onClick={() => void apply()}>
              {action}
            </Button>
          </DialogFooter>
        </Dialog>
      ),
      undefined,
      dialogID,
    )
  }

  return {
    list,
    create,
    newFolder: (project: string) => edit(project),
    reorder,
    drag: (row?: SessionRow) => {
      dragged = row
    },
    drop: (project: string, folder?: string) => {
      const session = dragged?.session
      dragged = undefined

      if (
        !session?.projectID ||
        session.parentID ||
        session.archived ||
        navigationKey(session.server, session.projectID) !== project
      )
        return
      move(project, session.id, folder)
    },
    menu: (target: Target) => {
      if (!target.projectID) return
      const project = navigationKey(target.server, target.projectID)

      if (target.type === "project")
        return <Menu.Item onSelect={() => edit(project)}>{language.t("folders.new")}</Menu.Item>

      return (
        <>
          <Show when={!target.folder.archived.length}>
            <Menu.Item onSelect={() => void create(target)}>{language.t("command.session.new")}</Menu.Item>
          </Show>
          <Menu.Item onSelect={() => edit(project, target.folder)}>{language.t("common.rename")}</Menu.Item>
          <Menu.Item
            onSelect={() => {
              const ctx = global.serverCtx(target.server)
              const directory = ctx?.projects.list().find((item) => item.id === target.projectID)?.worktree

              if (!ctx || !directory) return showToast({ title: language.t("common.requestFailed") })
              void dialog.show(() => <FolderDialog folder={target.folder} api={ctx.sdk.api} directory={directory} />)
            }}
          >
            {language.t("folders.settings")}
          </Menu.Item>
          <Menu.Item
            onSelect={() => update("folders", (item) => item.id === target.folder.id, "pinned", !target.folder.pinned)}
          >
            {language.t(target.folder.pinned ? "sidebar.recent.unpin" : "sidebar.recent.pin")}
          </Menu.Item>
          <Menu.Sub gutter={4} overlap>
            <Menu.SubTrigger>{language.t("folders.color")}</Menu.SubTrigger>
            <Menu.Portal>
              <Menu.SubContent class="min-w-[140px]">
                <Menu.RadioGroup
                  value={target.folder.color ?? "default"}
                  onChange={(value) =>
                    update(
                      "folders",
                      (item) => item.id === target.folder.id,
                      "color",
                      GROUP_COLORS.find((color) => color === value),
                    )
                  }
                >
                  <Menu.RadioItem closeOnSelect value="default">
                    {language.t("common.default")}
                  </Menu.RadioItem>
                  <For each={GROUP_COLORS}>
                    {(color) => (
                      <Menu.RadioItem closeOnSelect value={color}>
                        <GroupSquare color={color} />
                        {language.t(`common.color.${color}`)}
                      </Menu.RadioItem>
                    )}
                  </For>
                </Menu.RadioGroup>
              </Menu.SubContent>
            </Menu.Portal>
          </Menu.Sub>
          <Show when={peers(target.folder).at(0)?.id !== target.folder.id}>
            <Menu.Item onSelect={() => step(target.folder, -1)}>{language.t("sidebar.recent.moveUp")}</Menu.Item>
          </Show>
          <Show when={peers(target.folder).at(-1)?.id !== target.folder.id}>
            <Menu.Item onSelect={() => step(target.folder, 1)}>{language.t("sidebar.recent.moveDown")}</Menu.Item>
          </Show>
          <Show when={target.folder.members.length}>
            <Menu.Item onSelect={() => archive(target)}>
              {language.t(target.folder.archived.length ? "navigation.rowAction.undo.archive" : "common.archive")}
            </Menu.Item>
          </Show>
          <Show when={!target.folder.archived.length}>
            <Menu.Item onSelect={() => remove(target.folder)}>{language.t("common.delete")}</Menu.Item>
          </Show>
        </>
      )
    },
    moveMenu: (row: SessionRow) => {
      const session = row.session

      if (!session.projectID || session.parentID || row.archived) return
      const project = navigationKey(session.server, session.projectID)

      return (
        <Menu.Sub gutter={4} overflowPadding={16} overlap>
          <Menu.SubTrigger>{language.t("folders.move")}</Menu.SubTrigger>
          <Menu.Portal>
            <Menu.SubContent class="max-w-64">
              <Menu.Item onSelect={() => edit(project, undefined, session.id)}>{language.t("folders.new")}</Menu.Item>
              <Show when={list(project).some((folder) => folder.members.includes(session.id))}>
                <Menu.Item onSelect={() => move(project, session.id)}>{language.t("folders.root")}</Menu.Item>
              </Show>
              <For
                each={list(project).filter((folder) => !folder.archived.length && !folder.members.includes(session.id))}
              >
                {(folder) => (
                  <Menu.Item onSelect={() => move(project, session.id, folder.id)}>
                    <span class="truncate" title={folder.name}>
                      {folder.name}
                    </span>
                  </Menu.Item>
                )}
              </For>
            </Menu.SubContent>
          </Menu.Portal>
        </Menu.Sub>
      )
    },
  }
}
