import { createResource, createSignal, Show } from "solid-js"
import { isConflictError, type ExperimentalProjectInstructionsGetOutput } from "@opencode/client/promise"
import { Button } from "@opencode/ui/button"
import { Dialog, DialogFooter, DialogHeader, DialogTitleGroup } from "@opencode/ui/dialog"
import { useDialog } from "@opencode/ui/context/dialog"
import { Textarea } from "@opencode/ui/textarea"
import { useLanguage } from "@/runtime/i18n/language"
import { useServerCtx } from "@/runtime/server/runtime"
import { ServerConnection } from "@/runtime/server/registry"
import { SettingsRow } from "../row"

export function ProjectInstructionsSetting(props: { projectID?: string; server: ServerConnection.Any }) {
  const language = useLanguage()
  const dialog = useDialog()
  const ctx = useServerCtx(() => props.server)

  const [document, actions] = createResource(
    () => {
      const api = ctx()?.sdk.api.experimental.projectInstructions

      return api && ServerConnection.local(props.server) && props.projectID && props.projectID !== "global"
        ? { api, projectID: props.projectID }
        : undefined
    },
    async (target) => target.api.get({ projectID: target.projectID }).catch(() => undefined),
  )

  return (
    <SettingsRow
      title={language.t("project.instructions.title")}
      description={
        <Show
          when={document()}
          fallback={language.t(document.loading ? "common.loading" : "project.instructions.unavailable")}
        >
          {(current) => (
            <>
              <bdi dir="auto" class="[overflow-wrap:anywhere]">
                {current().path}
              </bdi>
              <Show when={!current().applies}>
                <div>{language.t("project.instructions.disabled")}</div>
              </Show>
            </>
          )}
        </Show>
      }
    >
      <Show when={document()}>
        {(current) => (
          <Button
            variant="neutral"
            onClick={() => {
              const api = ctx()?.sdk.api.experimental.projectInstructions
              const projectID = props.projectID

              if (!api || !projectID) return
              const initial = current()
              void dialog.push(() => (
                <ProjectInstructionsEditor
                  initial={initial}
                  load={() => api.get({ projectID })}
                  save={(text, revision) => api.save({ projectID, text, revision })}
                  saved={(next) => actions.mutate(next)}
                />
              ))
            }}
          >
            {language.t(current().exists ? "common.edit" : "project.instructions.create")}
          </Button>
        )}
      </Show>
    </SettingsRow>
  )
}

function ProjectInstructionsEditor(props: {
  initial: ExperimentalProjectInstructionsGetOutput
  load: () => Promise<ExperimentalProjectInstructionsGetOutput>
  save: (text: string, revision: string) => Promise<ExperimentalProjectInstructionsGetOutput>
  saved: (next: ExperimentalProjectInstructionsGetOutput) => void
}) {
  const language = useLanguage()
  const dialog = useDialog()
  const [source, setSource] = createSignal(props.initial)
  const [text, setText] = createSignal(props.initial.text)
  const [busy, setBusy] = createSignal(false)
  const [error, setError] = createSignal<"conflict" | "failed">()
  const [latest, setLatest] = createSignal<string>()

  return (
    <Dialog class="[&_[data-slot=dialog-footer]]:flex-wrap">
      <DialogHeader>
        <DialogTitleGroup
          title={language.t("project.instructions.title")}
          description={language.t("project.instructions.git")}
        />
      </DialogHeader>
      <div class="flex flex-col gap-3 px-5">
        <bdi dir="auto" class="[overflow-wrap:anywhere]">
          {source().path}
        </bdi>
        <Textarea
          autofocus
          aria-label={language.t("project.instructions.title")}
          value={text()}
          rows={10}
          maxLength={262144}
          readOnly={busy()}
          onInput={(event) => setText(event.currentTarget.value)}
        />
        <Show when={error()}>{(failure) => <p role="alert">{language.t(`project.instructions.${failure()}`)}</p>}</Show>
        <Show when={latest() !== undefined}>
          <Textarea aria-label={language.t("project.instructions.disk")} readOnly rows={5} value={latest()} />
        </Show>
      </div>
      <DialogFooter>
        <Button variant="ghost" disabled={busy()} onClick={() => dialog.close()}>
          {language.t("common.cancel")}
        </Button>
        <Show when={error() === "conflict"}>
          <Button
            variant="neutral"
            disabled={busy()}
            onClick={async () => {
              setBusy(true)

              try {
                const current = await props.load()
                setLatest(current.text)
                setSource(current)
                setError(undefined)
              } catch {
                setError("conflict")
              } finally {
                setBusy(false)
              }
            }}
          >
            {language.t("project.instructions.reload")}
          </Button>
        </Show>
        <Button
          variant="submit"
          disabled={busy() || error() === "conflict"}
          onClick={async () => {
            setBusy(true)

            try {
              const next = await props.save(text(), source().revision)

              props.saved(next)
              dialog.close()
            } catch (cause) {
              setError(isConflictError(cause) ? "conflict" : "failed")
            } finally {
              setBusy(false)
            }
          }}
        >
          {language.t("common.save")}
        </Button>
      </DialogFooter>
    </Dialog>
  )
}
