import path from "node:path"
import { scheduler } from "node:timers/promises"
import { Notification } from "electron"

const library = "codeberth-access"

let binding: ReturnType<typeof load> | undefined

async function load() {
  const ffi = await import("ffi-rs")
  ffi.open({ library, path: path.join(process.resourcesPath, "access.dylib") })

  return ffi
}

async function read(
  funcName: "notificationAccess" | "locationAccess" | "authorizeNotifications" | "delivered",
  id?: string,
) {
  if (process.platform !== "darwin") return -1
  const ffi = await (binding ??= load())

  return ffi.load({
    library,
    funcName,
    retType: ffi.DataType.I32,
    runInNewThread: true,
    paramsType: id ? [ffi.DataType.String] : [],
    paramsValue: id ? [id] : [],
  })
}

export async function privacyStatus() {
  const [notifications, location] = await Promise.all([
    read("notificationAccess").catch(() => -1),
    read("locationAccess").catch(() => -1),
  ])

  return {
    notifications: ["not-determined", "denied", "granted", "granted", "granted"][notifications] ?? "unknown",
    location: ["not-determined", "restricted", "denied", "granted", "granted"][location] ?? "unknown",
  }
}

let probe: Notification | undefined

export async function testNotification(body: string) {
  if (!Notification.isSupported() || (await read("authorizeNotifications")) !== 1) return false
  const test = new Notification({ title: "Codeberth", body, silent: false })
  probe?.close()
  probe = test

  const shown = await new Promise<boolean>((resolve) => {
    const timer = setTimeout(() => resolve(false), 5000)
    test.once("show", () => {
      clearTimeout(timer)
      resolve(true)
    })
    test.once("failed", () => {
      clearTimeout(timer)
      resolve(false)
    })
    test.show()
  })

  if (!shown) return false

  for (const delay of [100, 300, 600, 1000]) {
    await scheduler.wait(delay)

    if ((await read("delivered", test.id)) === 1) return true
  }

  return false
}
