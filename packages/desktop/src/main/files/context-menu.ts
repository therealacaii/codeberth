import { writeFile } from "node:fs/promises"
import path from "node:path"
import {
  BrowserWindow,
  ClipboardItem,
  Menu,
  clipboard,
  dialog,
  nativeImage,
  shell,
  type MenuItemConstructorOptions,
  type WebContents,
} from "electron"
import { nativeT } from "../native/translations"

type Choice = "closed" | "save" | "copy" | "failed" | { application?: string }

export async function fileMenu(
  contents: WebContents,
  target: { kind: "file" | "link" | "attachment" | "image"; path: string; selection?: string; readable: boolean },
  actions: { apps: readonly { name: string; path: string; id: string }[]; text: boolean } | null,
): Promise<Choice> {
  const win = BrowserWindow.fromWebContents(contents)

  if (!win || win.isDestroyed()) return "closed"
  const link = target.kind === "link"
  const file = target.kind === "file"
  const image = target.kind === "image"
  const value = target.path

  if (link && !/^https?:$/.test(URL.parse(value)?.protocol ?? "")) return "failed"

  if (file && !path.isAbsolute(value)) return "failed"

  return new Promise((resolve) => {
    const entries: MenuItemConstructorOptions[] = []

    if (link || file) {
      entries.push({
        label: nativeT(link ? "session.linkMenu.open" : "session.fileMenu.open"),
        click: () => resolve({}),
      })

      if (actions?.apps.length) {
        const open = (application: string) => resolve({ application })
        const code = actions.apps.find((item) => item.id === "com.microsoft.VSCode")

        if (file && code) entries.push({ label: nativeT("session.fileMenu.openVSCode"), click: () => open(code.path) })
        entries.push({
          label: nativeT("session.fileMenu.openWith"),
          submenu: actions.apps.map((app) => ({ label: app.name, click: () => open(app.path) })),
        })
      }

      entries.push({ type: "separator" })
    }

    entries.push({
      label: nativeT(image ? "desktop.menu.saveImage" : "session.fileMenu.saveAs"),
      click: () => {
        if (link) return contents.downloadURL(value)
        resolve("save")
      },
    })

    if (!image)
      entries.push({
        label: nativeT(link ? "session.linkMenu.copy" : file ? "session.location.copyPath" : "desktop.menu.copy"),
        click: () => clipboard.writeText(value),
      })

    if (image || (target.readable && actions?.text))
      entries.push({
        label: nativeT(image ? "desktop.menu.copyImage" : "session.fileMenu.copyContents"),
        click: () => resolve("copy"),
      })

    if (target.selection)
      entries.push({ label: nativeT("desktop.menu.copy"), click: () => clipboard.writeText(target.selection ?? "") })

    if (file && process.platform === "darwin")
      entries.push({
        label: nativeT("session.header.reveal.finder"),
        click: () => shell.showItemInFolder(value),
      })

    Menu.buildFromTemplate(entries).popup({ window: win, callback: () => resolve("closed") })
  })
}

export async function exportBytes(contents: WebContents, input: { name: string; bytes: Uint8Array; copy: boolean }) {
  const win = BrowserWindow.fromWebContents(contents)

  if (!win || win.isDestroyed()) return false

  if (input.copy) {
    const image = nativeImage.createFromBuffer(Buffer.from(input.bytes))

    if (image.isEmpty()) return false
    await clipboard.write([
      new ClipboardItem({ "image/png": new Blob([new Uint8Array(image.toPNG())], { type: "image/png" }) }),
    ])

    return true
  }

  const pick = await dialog.showSaveDialog(win, {
    title: nativeT("desktop.dialog.saveFile"),
    defaultPath: path.basename(input.name),
  })

  if (!pick.canceled && pick.filePath) await writeFile(pick.filePath, input.bytes)

  return true
}
