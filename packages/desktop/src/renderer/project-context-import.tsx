import { useLanguage, type ServerCtx } from "@opencode/app/desktop"
import {
  isConflictError,
  type ExperimentalMemoryGetOutput,
  type ExperimentalProjectInstructionsGetOutput,
} from "@opencode/client/promise"
import { Button } from "@opencode/ui/button"
import { Checkbox } from "@opencode/ui/checkbox"
import { useDialog } from "@opencode/ui/context/dialog"
import { Dialog, DialogBody, DialogFooter, DialogHeader, DialogTitleGroup } from "@opencode/ui/dialog"
import { Loader } from "@opencode/ui/loader"
import { MenuScroll } from "@opencode/ui/menu-scroll"
import { Textarea } from "@opencode/ui/textarea"
import { createMemo, createSignal, For, Show } from "solid-js"
import type { ContextDocument, ProjectContext } from "../shared/ipc-rpc/project-context"
import type { ElectronAPI } from "./api-types"

type Status = "saved" | "unchanged" | "conflict" | "failed"

const notesLimit = 200

const noteLength = 1000

const instructionsBytes = 262144

export function ProjectContextImport(props: {
  desktop: ElectronAPI
  api: ServerCtx["sdk"]["api"]
  destination: string
}) {
  const language = useLanguage()
  const dialog = useDialog()
  const [source, setSource] = createSignal<ProjectContext>()
  const [files, setFiles] = createSignal<ContextDocument[]>([])
  const [project, setProject] = createSignal<{ id: string; canonical: string }>()
  const [memory, setMemory] = createSignal<ExperimentalMemoryGetOutput>()
  const [rules, setRules] = createSignal<ExperimentalProjectInstructionsGetOutput>()
  const [selected, setSelected] = createSignal(new Set<ContextDocument>())
  const [edited, setEdited] = createSignal(new Map<ContextDocument, string>())
  const [loading, setLoading] = createSignal(true)
  const [picking, setPicking] = createSignal(false)
  const [pickError, setPickError] = createSignal(false)
  const [saving, setSaving] = createSignal<ContextDocument["kind"]>()
  const [noteStatus, setNoteStatus] = createSignal<Status>()
  const [ruleStatus, setRuleStatus] = createSignal<Status>()
  const busy = () => loading() || picking() || !!saving()
  const date = createMemo(() => new Intl.DateTimeFormat(language.intl(), { dateStyle: "medium" }))

  const documents = createMemo(() => [...(source()?.documents ?? []), ...files()])
  const forKind = (kind: ContextDocument["kind"]) => documents().filter((document) => document.kind === kind)

  const included = (kind: ContextDocument["kind"]) => forKind(kind).filter((document) => selected().has(document))
  const content = (document: ContextDocument) => (edited().get(document) ?? document.text).trim()

  async function loadTarget() {
    setLoading(true)

    try {
      const location = await props.api.location.get({ location: { directory: props.destination } })
      const target = location.project.id === "global" ? undefined : location.project
      setProject(target)

      if (!target) return

      const next = await Promise.all([
        props.api.experimental.memory.get().catch(() => undefined),
        props.api.experimental.projectInstructions.get({ projectID: target.id }).catch(() => undefined),
      ])

      setMemory(next[0])
      setRules(next[1])
      setNoteStatus(undefined)
      setRuleStatus(undefined)
    } catch {
      setProject(undefined)
    } finally {
      setLoading(false)
    }
  }

  void loadTarget()

  async function pick() {
    setPicking(true)
    setPickError(false)

    try {
      const next = await props.desktop.pickProjectContext({
        title: language.t("contextImport.source"),
        defaultPath: source()?.directory ?? props.destination,
      })

      if (!next) return
      setSource(next)
      setSelected(new Set<ContextDocument>())
      setEdited(new Map<ContextDocument, string>())
      setNoteStatus(undefined)
      setRuleStatus(undefined)
    } catch {
      setPickError(true)
    } finally {
      setPicking(false)
    }
  }

  async function pickNotes() {
    setPicking(true)
    setPickError(false)

    try {
      const picked = await props.desktop.openFilePicker({
        title: language.t("contextImport.files"),
        multiple: true,
        extensions: ["md", "markdown", "txt"],
        defaultPath: source()?.directory ?? props.destination,
      })

      if (!picked) return
      const found: ContextDocument[] = []

      try {
        for (const file of picked.files) {
          if (file.size > instructionsBytes) {
            setPickError(true)
            continue
          }

          await props.desktop
            .readPickedFile(picked.token, file.path)
            .then((bytes) => {
              const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes).trim()

              if (text) found.push({ kind: "memory", source: "", path: file.name, text })
            })
            .catch(() => setPickError(true))
        }
      } finally {
        await props.desktop.releasePickedFiles(picked.token)
      }

      setFiles((previous) => [
        ...previous,
        ...found.filter(
          (document) => !previous.some((item) => item.path === document.path && item.text === document.text),
        ),
      ])
    } catch {
      setPickError(true)
    } finally {
      setPicking(false)
    }
  }

  const nextNotes = createMemo(() => {
    const target = project()
    const base = memory()

    if (!target || !base) return []

    const existing = new Set(
      base.entries.filter((entry) => entry.projectID === target.id).map((entry) => entry.text.trim()),
    )

    return [...new Set(included("memory").map(content))].filter((text) => !existing.has(text))
  })

  const nextRules = createMemo(() => {
    const base = rules()?.text ?? ""
    const normalized = (text: string) => text.replaceAll("\r\n", "\n").trim()

    return included("instructions").reduce((text, document) => {
      const addition = content(document)

      if (!addition || `\n${normalized(text)}\n`.includes(`\n${normalized(addition)}\n`)) return text
      const newline = text.includes("\r\n") ? "\r\n" : "\n"

      return `${text}${text ? newline + newline : ""}${normalized(addition).replaceAll("\n", newline)}${newline}`
    }, base)
  })

  const badNote = () =>
    included("memory").some((document) => !content(document) || content(document).length > noteLength)

  const beyondNotes = () => (memory()?.entries.length ?? 0) + nextNotes().length > notesLimit
  const beyondRules = () => new TextEncoder().encode(nextRules()).length > instructionsBytes

  async function saveNotes() {
    const base = memory()
    const target = project()

    if (busy() || !base || !target || badNote() || beyondNotes()) return

    if (nextNotes().length === 0) {
      setNoteStatus("unchanged")

      return
    }

    setSaving("memory")

    try {
      setMemory(
        await props.api.experimental.memory.save({
          ...base,
          entries: [
            ...base.entries,
            ...nextNotes().map((text) => ({ id: crypto.randomUUID(), projectID: target.id, text })),
          ],
        }),
      )
      setNoteStatus("saved")
    } catch (error) {
      setNoteStatus(isConflictError(error) ? "conflict" : "failed")
    } finally {
      setSaving(undefined)
    }
  }

  async function saveRules() {
    const base = rules()
    const target = project()

    if (busy() || !base || !target || beyondRules()) return

    if (base.text === nextRules()) {
      setRuleStatus("unchanged")

      return
    }

    setSaving("instructions")

    try {
      setRules(
        await props.api.experimental.projectInstructions.save({
          projectID: target.id,
          revision: base.revision,
          text: nextRules(),
        }),
      )
      setRuleStatus("saved")
    } catch (error) {
      setRuleStatus(isConflictError(error) ? "conflict" : "failed")
    } finally {
      setSaving(undefined)
    }
  }

  return (
    <Dialog size="large" preventBackdropDismiss={!!saving()}>
      <DialogHeader hideClose={!!saving()}>
        <DialogTitleGroup
          title={language.t("contextImport.title")}
          description={language.t("contextImport.description")}
        />
      </DialogHeader>
      <DialogBody>
        <MenuScroll class="min-h-0 flex-1" viewportClass="px-4">
          <div class="grid gap-4 pb-4">
            <div class="grid gap-2">
              <div>
                {language.t("contextImport.destination")}:{" "}
                <bdi class="[overflow-wrap:anywhere]">{project()?.canonical ?? props.destination}</bdi>
              </div>
              <Show when={loading()}>
                <div class="flex items-center gap-2" role="status">
                  <Loader />
                  {language.t("common.loading")}
                </div>
              </Show>
              <Show when={!loading() && !project()}>
                <p role="status">{language.t("contextImport.projectUnavailable")}</p>
              </Show>
              <div class="flex flex-wrap items-center gap-2">
                <Button variant="outline" disabled={busy()} onClick={() => void pick()}>
                  {language.t("contextImport.source")}
                </Button>
                <Button variant="ghost" disabled={busy()} onClick={() => void pickNotes()}>
                  {language.t("contextImport.files")}
                </Button>
                <Show when={source()}>
                  {(value) => <bdi class="[overflow-wrap:anywhere]">{value().directory}</bdi>}
                </Show>
              </div>
              <Show when={pickError()}>
                <p role="alert">{language.t("contextImport.readFailed")}</p>
              </Show>
              <Show when={!source() && !picking()}>
                <p class="text-v2-text-text-secondary">{language.t("contextImport.discoverNotes")}</p>
              </Show>
              <Show when={source()?.documents.length === 0 && files().length === 0}>
                <p role="status">{language.t("contextImport.empty")}</p>
              </Show>
            </div>
            <For each={["memory", "instructions"] as const}>
              {(kind) => (
                <Show when={forKind(kind).length > 0}>
                  <section
                    class="grid gap-2 border-t border-v2-border-border-base pt-3"
                    aria-label={language.t(`contextImport.${kind}`)}
                    data-focus-scope
                  >
                    <h3 class="font-medium">{language.t(`contextImport.${kind}`)}</h3>
                    <Show when={kind === "memory"}>
                      <p class="text-v2-text-text-secondary">
                        {language.t(memory()?.enabled ? "contextImport.memoryEnabled" : "contextImport.memoryDisabled")}
                      </p>
                      <Show when={!loading() && project() && !memory()}>
                        <p role="status">{language.t("settings.memory.unavailable")}</p>
                      </Show>
                    </Show>
                    <Show when={kind === "instructions"}>
                      <p class="text-v2-text-text-secondary">{language.t("contextImport.rulesAppend")}</p>
                      <Show when={!loading() && project() && !rules()}>
                        <p role="status">{language.t("project.instructions.unavailable")}</p>
                      </Show>
                      <Show when={rules()} keyed>
                        {(base) => (
                          <details class="grid gap-1">
                            <summary class="cursor-pointer rounded-sm">
                              {language.t("contextImport.currentRules")}
                            </summary>
                            <bdi class="[overflow-wrap:anywhere]">{base.path}</bdi>
                            <Show when={!base.applies}>
                              <p>{language.t("project.instructions.disabled")}</p>
                            </Show>
                            <pre class="whitespace-pre-wrap [overflow-wrap:anywhere]">
                              {base.text || language.t("contextImport.noRules")}
                            </pre>
                          </details>
                        )}
                      </Show>
                    </Show>
                    <Show
                      when={kind === "instructions" && included("instructions").length > 0 && rules() && !beyondRules()}
                    >
                      <details>
                        <summary class="cursor-pointer rounded-sm">{language.t("contextImport.combinedRules")}</summary>
                        <pre class="whitespace-pre-wrap [overflow-wrap:anywhere]">{nextRules()}</pre>
                      </details>
                    </Show>
                    <For each={forKind(kind)}>
                      {(document) => (
                        <div class="grid gap-1 rounded-md border border-v2-border-border-base p-2">
                          <Checkbox
                            appearance="compact"
                            disabled={busy()}
                            checked={selected().has(document)}
                            onChange={(checked) => {
                              const next = new Set(selected())

                              if (checked) next.add(document)
                              else next.delete(document)
                              setSelected(next)
                            }}
                            description={
                              <span>
                                {document.source || language.t("contextImport.markdown")}
                                {document.updated === undefined ? "" : ` · ${date().format(document.updated)}`}
                              </span>
                            }
                          >
                            <bdi class="[overflow-wrap:anywhere]">{document.path}</bdi>
                          </Checkbox>
                          <details class="min-w-0 ps-5">
                            <summary class="cursor-pointer rounded-sm">{language.t("contextImport.preview")}</summary>
                            <Show
                              when={kind === "memory"}
                              fallback={<pre class="whitespace-pre-wrap [overflow-wrap:anywhere]">{document.text}</pre>}
                            >
                              <Textarea
                                class="max-w-full"
                                aria-label={language.t("contextImport.editNote", { path: document.path })}
                                readOnly={busy()}
                                rows={5}
                                value={edited().get(document) ?? document.text}
                                onInput={(event) => {
                                  const text = event.currentTarget.value
                                  setEdited((previous) => new Map(previous).set(document, text))
                                }}
                              />
                              <p
                                classList={{ "text-v2-text-text-secondary": content(document).length <= noteLength }}
                                role="status"
                              >
                                {language.t("contextImport.noteLength", {
                                  count: content(document).length,
                                  max: noteLength,
                                })}
                              </p>
                            </Show>
                          </details>
                        </div>
                      )}
                    </For>
                    <Show when={kind === "memory" && beyondNotes()}>
                      <p role="alert">{language.t("contextImport.notesFull", { max: notesLimit })}</p>
                    </Show>
                    <Show when={kind === "instructions" && beyondRules()}>
                      <p role="alert">{language.t("contextImport.rulesFull")}</p>
                    </Show>
                    <Show when={kind === "memory" ? noteStatus() : ruleStatus()}>
                      {(status) => <p role="status">{language.t(`contextImport.${status()}`)}</p>}
                    </Show>
                  </section>
                </Show>
              )}
            </For>
          </div>
        </MenuScroll>
      </DialogBody>
      <DialogFooter>
        <div class="flex w-full flex-wrap justify-end gap-2">
          <Button variant="ghost" disabled={!!saving()} onClick={() => void dialog.close()}>
            {language.t("common.close")}
          </Button>
          <Show when={noteStatus() === "conflict" || ruleStatus() === "conflict"}>
            <Button variant="outline" disabled={busy()} onClick={() => void loadTarget()}>
              {language.t("contextImport.reload")}
            </Button>
          </Show>
          <Button
            variant="outline"
            disabled={
              busy() ||
              !memory() ||
              !included("memory").length ||
              badNote() ||
              beyondNotes() ||
              noteStatus() === "conflict"
            }
            onClick={() => void saveNotes()}
          >
            {language.t("contextImport.saveNotes")}
          </Button>
          <Button
            variant="contrast"
            disabled={
              busy() || !rules() || !included("instructions").length || beyondRules() || ruleStatus() === "conflict"
            }
            onClick={() => void saveRules()}
          >
            {language.t("contextImport.saveRules")}
          </Button>
        </div>
      </DialogFooter>
    </Dialog>
  )
}
