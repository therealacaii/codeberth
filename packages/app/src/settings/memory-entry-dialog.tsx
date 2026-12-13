import { createSignal, onCleanup, Show } from "solid-js"
import type { ExperimentalMemoryGetOutput } from "@opencode/client/promise"
import { Button } from "@opencode/ui/button"
import { Dialog, DialogFooter, DialogHeader, DialogTitleGroup } from "@opencode/ui/dialog"
import { useDialog } from "@opencode/ui/context/dialog"
import { Select } from "@opencode/ui/select"
import { Textarea } from "@opencode/ui/textarea"
import { uuid } from "@opencode/util/uuid"
import { useLanguage } from "@/runtime/i18n/language"
import { showToast } from "@/shell/notifications/toast"

export type MemoryEntry = ExperimentalMemoryGetOutput["entries"][number]

export function MemoryEntryDialog(props: {
  entry?: MemoryEntry
  suggestion?: {
    title: string
    projectID?: string
    generate: (signal: AbortSignal) => Promise<string | undefined>
  }
  options: { id: string; label: string }[]
  save: (entry: MemoryEntry) => Promise<boolean>
}) {
  const language = useLanguage()
  const dialog = useDialog()
  const [text, setText] = createSignal(props.entry?.text ?? "")
  const [scope, setScope] = createSignal(props.entry?.projectID ?? props.suggestion?.projectID ?? "")
  const [busy, setBusy] = createSignal(false)
  const [failed, setFailed] = createSignal(false)
  const [generation, setGeneration] = createSignal<"ready" | "loading" | "empty" | "failed" | "off" | "review">("ready")

  const generationStatus = () => {
    const status = generation()

    return status !== "ready" && status !== "review" ? status : undefined
  }

  const controller = new AbortController()
  onCleanup(() => controller.abort())

  const id = props.entry?.id ?? uuid()
  let editor: HTMLTextAreaElement | undefined

  return (
    <Dialog>
      <DialogHeader>
        <DialogTitleGroup
          title={language.t(
            props.suggestion ? "settings.memory.proposal" : props.entry ? "common.edit" : "settings.memory.add",
          )}
          description={props.suggestion && language.t("settings.memory.proposalDescription")}
        />
      </DialogHeader>
      <div class="flex w-full flex-col gap-3 px-5">
        <Show when={props.suggestion}>
          {(source) => (
            <div class="min-w-0 [overflow-wrap:anywhere]">
              {language.t("settings.memory.source")}: <bdi dir="auto">{source().title}</bdi>
            </div>
          )}
        </Show>
        <Show when={props.suggestion && generation() !== "review"}>
          <Show when={generationStatus()}>
            {(status) => <p role="status">{language.t(`settings.memory.generation.${status()}`)}</p>}
          </Show>
          <Button
            autofocus
            variant="neutral"
            aria-disabled={generation() === "loading"}
            onClick={async () => {
              const suggestion = props.suggestion

              if (!suggestion || generation() === "loading") return

              setGeneration("loading")

              try {
                const note = await suggestion.generate(
                  AbortSignal.any([controller.signal, AbortSignal.timeout(30_000)]),
                )

                if (controller.signal.aborted) return

                if (note === undefined) return setGeneration("off")

                if (!note) return setGeneration("empty")

                setText(note)
                setGeneration("review")
                editor?.focus({ preventScroll: true })
              } catch {
                if (!controller.signal.aborted) setGeneration("failed")
              }
            }}
          >
            {language.t("settings.memory.generate")}
          </Button>
        </Show>
        <Show when={!props.suggestion || generation() === "review"}>
          <Textarea
            ref={(element) => (editor = element)}
            autofocus
            aria-label={language.t("settings.memory.note")}
            value={text()}
            maxLength={1000}
            rows={6}
            readOnly={busy()}
            onInput={(event) => setText(event.currentTarget.value)}
          />
          <Select
            aria-label={language.t("settings.memory.scope")}
            options={props.options}
            current={props.options.find((item) => item.id === scope())}
            // Select treats an empty key as no selection; the saved global scope is still null.
            value={(item) => item.id || "all-projects"}
            label={(item) => item.label}
            disabled={busy()}
            onSelect={(item) => setScope(item?.id ?? "")}
          />
        </Show>
        <Show when={failed()}>
          <p role="alert">{language.t("settings.memory.failed")}</p>
        </Show>
      </div>
      <DialogFooter>
        <Button variant="ghost" disabled={busy()} onClick={() => dialog.close()}>
          {language.t(props.suggestion && generation() === "review" ? "settings.memory.reject" : "common.cancel")}
        </Button>
        <Show when={!props.suggestion || generation() === "review"}>
          <Button
            variant="submit"
            disabled={busy() || !text().trim()}
            onClick={async () => {
              setBusy(true)
              const saved = await props.save({ id, text: text().trim(), projectID: scope() || null })
              setBusy(false)

              if (!saved) return setFailed(true)

              showToast({ variant: "success", title: language.t("settings.memory.saved") })
              dialog.close()
            }}
          >
            {language.t("common.save")}
          </Button>
        </Show>
      </DialogFooter>
    </Dialog>
  )
}
