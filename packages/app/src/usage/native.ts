import { usageConnection, usageIndicator, watchUsage } from "@opencode/client/solid"
import type { LocationRef, IntegrationInfo } from "@opencode/client/promise"
import type { UsageLimits } from "@opencode/schema/usage-limits"
import { createSignal, onCleanup } from "solid-js"
import { createKeyed } from "@opencode/plugin/gui"
import { useData } from "@/runtime/server/current"
import { useServerSDK } from "@/runtime/server/client"
import { useLanguage } from "@/runtime/i18n/language"

export function createNativeUsage(location: () => LocationRef | undefined) {
  const data = useData()
  const sdk = useServerSDK()
  const language = useLanguage()
  const [snapshot, publish] = createSignal<UsageLimits.Snapshot | null>(null)

  createKeyed(
    () => {
      if (sdk.connection.status() !== "connected") return

      return location() ?? data.location.default()
    },
    (ref) => {
      void data.location.flags.sync(ref).catch(() => undefined)
      createKeyed(
        () => data.location.flag("native_usage", ref),
        () => {
          onCleanup(watchUsage(data, sdk.api, ref, publish))
          onCleanup(() => publish(null))
        },
      )
    },
    { equals: (a, b) => a.directory === b.directory && a.workspaceID === b.workspaceID },
  )

  return (providerID: string, modelID?: string, account?: { integration: IntegrationInfo; id: string }) => {
    const current = snapshot()

    if (!current) return

    const resolve = () => {
      if (!modelID && providerID === "google-antigravity")
        return current.activity.find((item) => item.connection.integrationID === providerID && item.connection.active)

      if (!account) return usageConnection(current, providerID, modelID)

      const connections = account.integration.connections

      const keys = connections
        .map((item) => (item.type === "credential" ? `credential:${item.id}` : `env:${item.name}`))
        .sort()

      const index = keys.indexOf(`credential:${account.id}`)

      if (index < 0) return

      const ordinal = keys.length > 1 ? index + 1 : undefined

      const matches = current.activity.filter(
        (row) =>
          row.connection.integrationID === account.integration.id &&
          row.connection.providerID === providerID &&
          row.connection.ordinal === ordinal &&
          !row.connection.modelIDs,
      )

      if (matches.length === 1) return matches[0]
    }

    const row = resolve()

    if (!row) return

    const indicator = usageIndicator(current, row, modelID)

    const group =
      providerID === "google-antigravity"
        ? row.measurements
            .filter(
              (item) =>
                item.scope.family &&
                item.state === "known" &&
                item.unit === "percent" &&
                item.remaining !== undefined &&
                !item.conflict,
            )
            .toSorted((a, b) => (a.remaining ?? Infinity) - (b.remaining ?? Infinity))[0]
        : undefined

    const quota = group ?? indicator.quota
    const failure = indicator.failure
    const name = row.connection.name + (row.connection.ordinal ? ` #${row.connection.ordinal}` : "")
    const locale = language.intl()

    const summary = () => {
      if (row.connection.needsAuth) return language.t("usage.native.auth")

      if (failure?.error === "permission") return language.t("usage.native.permission")

      if (failure?.error === "auth") return language.t("usage.native.auth")

      if (failure) return language.t(failure.error === "limited" ? "usage.native.limited" : "usage.native.unavailable")

      if (
        (current.privacy?.analytics === false || providerID === "google-antigravity") &&
        quota?.remaining === undefined
      )
        return language.t("usage.native.unavailable")

      if (!quota || quota.remaining === undefined)
        return `${row.requests.length.toLocaleString(locale)} / ${(60).toLocaleString(locale, { style: "unit", unit: "second" })}`

      const remaining = language.t("quota.strategy.remaining")

      if (quota.unit === "percent")
        return `${group?.scope.family ?? remaining}: ${(quota.remaining / 100).toLocaleString(locale, { style: "percent", maximumFractionDigits: 1 })}`

      const unit = quota.unit === "credits" || quota.unit === "tokens" ? quota.unit : "requests"
      const prefix = quota.source === "manual" ? `${language.t("quota.strategy.manual")} · ` : ""

      return `${prefix}${remaining}: ${quota.remaining.toLocaleString(locale)} ${language.t(`usage.native.${unit}`)}`
    }

    const reset = group ? group.resetsAt : indicator.reset
    const resets = reset ? new Date(reset).toLocaleString(locale) : ""
    const label = summary()

    return {
      name,
      label,
      resets,
      reached: !!failure || row.connection.needsAuth || (!quota?.conflict && quota?.remaining === 0),
      ordinal: row.connection.ordinal,
    }
  }
}
