import { For, Show, Suspense, createMemo, createResource, createSignal } from "solid-js"
import { isConflictError, type ExperimentalMemoryGetOutput, type OpenCodeClient } from "@opencode/client/promise"
import { Button } from "@opencode/ui/button"
import { Dialog, DialogFooter, DialogHeader, DialogTitleGroup } from "@opencode/ui/dialog"
import { useDialog } from "@opencode/ui/context/dialog"
import { Select } from "@opencode/ui/select"
import { Switch } from "@opencode/ui/switch"
import { TextInput } from "@opencode/ui/text-input"
import { useLanguage } from "@/runtime/i18n/language"
import { useServerCtx } from "@/runtime/server/runtime"
import { useServers } from "@/runtime/server/registry"
import { MemoryEntryDialog, type MemoryEntry } from "../memory-entry-dialog"
import { SettingsList } from "../list"
import { SettingsRow } from "../row"

export function MemorySettings() {
  const language = useLanguage()
  const servers = useServers()
  const server = useServerCtx(() => servers.list.find((item) => servers.local(item)))
  const sdk = () => server()?.memoryAvailable && server()?.sdk.api

  return (
    <Show when={sdk()} keyed>
      {(api) => (
        <section class="settings-section" aria-label={language.t("settings.memory.section")}>
          <h3 class="settings-section-title">{language.t("settings.memory.section")}</h3>
          <Suspense fallback={<p role="status">{language.t("common.loading")}</p>}>
            <MemoryEditor api={api} />
          </Suspense>
        </section>
      )}
    </Show>
  )
}

function MemoryEditor(props: { api: OpenCodeClient }) {
  const language = useLanguage()
  const dialog = useDialog()
  const [snapshot, state] = createResource(() => props.api.experimental.memory.get().catch(() => undefined))
  const [projects] = createResource(() => props.api.project.list({ archived: true }).catch(() => []))
  const [search, setSearch] = createSignal("")
  const [busy, setBusy] = createSignal(false)
  const [error, setError] = createSignal<"conflict" | "failed">()
  const [project, setProject] = createSignal("")

  const [preview, previewActions] = createResource(
    () => snapshot() && { revision: snapshot()?.revision, projectID: project() || undefined },
    (input) => props.api.experimental.memory.preview({ projectID: input.projectID }).catch(() => undefined),
  )

  const options = createMemo(() => [
    { id: "", label: language.t("settings.memory.global") },
    ...(projects() ?? []).map((item) => ({ id: item.id, label: item.name || item.canonical })),
  ])

  const scopeName = (id: string | null) =>
    options().find((option) => option.id === (id ?? ""))?.label ?? language.t("settings.memory.unknownProject")

  async function save(base: ExperimentalMemoryGetOutput, change: Partial<ExperimentalMemoryGetOutput>) {
    if (busy()) return false
    setBusy(true)
    setError(undefined)

    try {
      state.mutate(await props.api.experimental.memory.save({ ...base, ...change }))

      return true
    } catch (cause) {
      const conflict = isConflictError(cause)
      setError(conflict ? "conflict" : "failed")

      if (conflict) await state.refetch()

      return false
    } finally {
      setBusy(false)
    }
  }

  function edit(entry?: MemoryEntry) {
    void dialog.push(() => (
      <MemoryEntryDialog
        entry={entry}
        options={options()}
        save={(item) => {
          const base = snapshot()

          if (!base) return Promise.resolve(false)

          if (
            entry &&
            !base.entries.some(
              (current) =>
                current.id === entry.id && current.text === entry.text && current.projectID === entry.projectID,
            )
          )
            return Promise.resolve(false)

          return save(base, {
            entries: entry
              ? base.entries.map((current) => (current.id === item.id ? item : current))
              : [...base.entries, item],
          })
        }}
      />
    ))
  }

  return (
    <SettingsList>
      <SettingsRow title={language.t("settings.memory.title")} description={language.t("settings.memory.description")}>
        <Show
          when={snapshot()}
          fallback={
            <span role="status">{language.t(snapshot.loading ? "common.loading" : "settings.memory.unavailable")}</span>
          }
        >
          {(current) => (
            <Switch
              id="settings-personal-memory"
              checked={current().enabled}
              disabled={busy()}
              hideLabel
              onChange={(enabled) => void save(current(), { enabled })}
            >
              {language.t("settings.memory.title")}
            </Switch>
          )}
        </Show>
      </SettingsRow>
      <Show when={snapshot()}>
        {(current) => (
          <div class="flex min-w-0 flex-col gap-3 py-4" data-focus-scope>
            <p class="text-text-weak">{language.t("settings.memory.manual")}</p>
            <Show when={error()}>{(failure) => <p role="alert">{language.t(`settings.memory.${failure()}`)}</p>}</Show>
            <div class="flex flex-wrap items-center gap-2">
              <TextInput
                class="max-w-full"
                aria-label={language.t("settings.memory.search")}
                placeholder={language.t("settings.memory.search")}
                value={search()}
                onInput={(event) => setSearch(event.currentTarget.value)}
              />
              <Button variant="neutral" disabled={busy() || current().entries.length >= 200} onClick={() => edit()}>
                {language.t("settings.memory.add")}
              </Button>
            </div>
            <Show when={current().enabled}>
              <div class="flex flex-wrap items-center gap-2">
                <div>{language.t("settings.memory.preview")}</div>
                <Select
                  aria-label={language.t("settings.memory.preview")}
                  options={options()}
                  current={options().find((item) => item.id === project())}
                  value={(item) => item.id || "all-projects"}
                  label={(item) => item.label}
                  onSelect={(item) => setProject(item?.id ?? "")}
                />
                <Show when={!preview.loading && !preview()}>
                  <Button variant="ghost" onClick={() => void previewActions.refetch()}>
                    {language.t("common.retry")}
                  </Button>
                </Show>
              </div>
            </Show>
            <For
              each={current().entries.filter((item) =>
                `${item.text}\n${scopeName(item.projectID)}`
                  .toLocaleLowerCase()
                  .includes(search().trim().toLocaleLowerCase()),
              )}
              fallback={
                <p role="status">
                  {language.t(current().entries.length ? "settings.memory.noMatches" : "settings.memory.empty")}
                </p>
              }
            >
              {(entry) => (
                <SettingsRow
                  title={
                    <bdi dir="auto" class="whitespace-pre-wrap [overflow-wrap:anywhere]">
                      {entry.text}
                    </bdi>
                  }
                  description={
                    <>
                      <bdi dir="auto" class="[overflow-wrap:anywhere]">
                        {scopeName(entry.projectID)}
                      </bdi>
                      <Show when={current().enabled && !preview.loading && preview()?.selected.includes(entry.id)}>
                        <div>{language.t("settings.memory.included")}</div>
                      </Show>
                      <Show when={current().enabled && !preview.loading && preview()?.omitted.includes(entry.id)}>
                        <div>{language.t("settings.memory.omitted")}</div>
                      </Show>
                    </>
                  }
                >
                  <div class="flex flex-wrap gap-1">
                    <Button variant="ghost" disabled={busy()} onClick={() => edit(entry)}>
                      {language.t("common.edit")}
                    </Button>
                    <Button
                      variant="ghost-danger"
                      disabled={busy()}
                      onClick={() => {
                        void dialog.push(() => (
                          <DeleteMemoryDialog
                            remove={() => {
                              const base = snapshot()

                              if (!base) return Promise.resolve(false)
                              const target = base.entries.find((item) => item.id === entry.id)

                              if (!target) return Promise.resolve(true)

                              if (target.text !== entry.text || target.projectID !== entry.projectID)
                                return Promise.resolve(false)

                              return save(base, { entries: base.entries.filter((item) => item.id !== entry.id) })
                            }}
                          />
                        ))
                      }}
                    >
                      {language.t("common.delete")}
                    </Button>
                  </div>
                </SettingsRow>
              )}
            </For>
          </div>
        )}
      </Show>
    </SettingsList>
  )
}

function DeleteMemoryDialog(props: { remove: () => Promise<boolean> }) {
  const language = useLanguage()
  const dialog = useDialog()
  const [busy, setBusy] = createSignal(false)
  const [failed, setFailed] = createSignal(false)

  return (
    <Dialog fit>
      <DialogHeader>
        <DialogTitleGroup title={language.t("settings.memory.delete")} />
      </DialogHeader>
      <Show when={failed()}>
        <p role="alert" class="px-5">
          {language.t("settings.memory.failed")}
        </p>
      </Show>
      <DialogFooter>
        <Button variant="ghost" autofocus disabled={busy()} onClick={() => dialog.close()}>
          {language.t("common.cancel")}
        </Button>
        <Button
          variant="danger"
          disabled={busy()}
          onClick={async () => {
            setBusy(true)
            const removed = await props.remove()
            setBusy(false)

            if (removed) dialog.close()
            else setFailed(true)
          }}
        >
          {language.t("common.delete")}
        </Button>
      </DialogFooter>
    </Dialog>
  )
}
