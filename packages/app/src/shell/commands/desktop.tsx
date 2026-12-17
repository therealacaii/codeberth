import { useLanguage } from "@/runtime/i18n/language"
import { usePlatform } from "@/runtime/platform/platform"
import { useDialog } from "@opencode/ui/context/dialog"
import { Dialog, DialogBody, DialogHeader, DialogTitleGroup } from "@opencode/ui/dialog"
import { versionLabel } from "@opencode/util/codeberth-version"
import { For } from "solid-js"
import { useCommand, type CommandOption } from "./command"
import "./whats-new.css"

export const exportLogsCommand = { id: "logs.export" }

export const whatsNewCommand = { id: "desktop.whatsNew" }

export function DesktopCommands() {
  const command = useCommand()
  const language = useLanguage()
  const platform = usePlatform()
  const dialog = useDialog()

  command.register("desktop", () => {
    const commands: CommandOption[] = []

    if (platform.platform !== "desktop") return commands

    commands.push({
      ...whatsNewCommand,
      title: language.t("desktop.menu.whatsNew"),
      category: language.t("desktop.menu.help"),
      onSelect: () => void dialog.show(() => <WhatsNew />),
    })

    if (!platform.exportDebugLogs) return commands

    commands.push({
      ...exportLogsCommand,
      title: language.t("command.logs.export"),
      category: language.t("command.category.settings"),
      onSelect: () => void platform.exportDebugLogs?.(),
    })

    return commands
  })

  return null
}

const sections = [
  ["whatsNew.features", ["library", "folders", "side", "work", "results", "browser", "media"]],
  ["whatsNew.navigation", ["split", "keys", "links"]],
  ["repositories.title", ["repositories", "issues", "review", "actions", "pins"]],
  ["quota.strategy.section", ["usage", "limits", "budget", "analytics", "context", "google"]],
  ["whatsNew.fixes", ["drafts", "stop", "panes", "speed", "access", "engine"]],
] as const

function WhatsNew() {
  const language = useLanguage()
  const platform = usePlatform()
  const headings: HTMLHeadingElement[] = []

  return (
    <Dialog size="large" class="whats-new">
      <DialogHeader>
        <DialogTitleGroup
          title={language.t("desktop.menu.whatsNew")}
          description={`Codeberth ${versionLabel(platform.version ?? "")}`}
        />
      </DialogHeader>
      <DialogBody>
        <nav aria-label={language.t("desktop.menu.whatsNew")}>
          <For each={sections}>
            {([title], index) => (
              <button
                type="button"
                onClick={() => {
                  const heading = headings[index()]
                  heading.focus({ preventScroll: true })
                  heading.scrollIntoView({ block: "start" })
                }}
              >
                {language.t(title)}
              </button>
            )}
          </For>
        </nav>
        <div class="release-notes" tabindex="0" role="region" aria-label={language.t("desktop.menu.whatsNew")}>
          <For each={sections}>
            {([title, items], index) => (
              <section>
                <h2 tabindex="-1" ref={(el) => (headings[index()] = el)}>
                  {language.t(title)}
                </h2>
                <ul>
                  <For each={items}>{(key) => <li>{language.t(`whatsNew.${key}`)}</li>}</For>
                </ul>
              </section>
            )}
          </For>
        </div>
      </DialogBody>
    </Dialog>
  )
}
