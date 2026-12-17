import { Button } from "@opencode/ui/button"
import { useDialog } from "@opencode/ui/context/dialog"
import { Loader } from "@opencode/ui/loader"
import { ProviderIcon } from "@opencode/ui/provider-icon"
import { createEffect, createMemo, createResource, createSignal, For, onCleanup, Show } from "solid-js"
import { useLanguage } from "@/runtime/i18n/language"
import { useServerSDK } from "@/runtime/server/client"
import { activeProviderAccount, providerAccounts } from "./accounts"
import { DialogCodexReset } from "./reset"

export function SubscriptionDetails(props: {
  directory?: string
  onGo: (go: boolean | undefined) => void
  onProviders: (providers: Map<string, string>) => void
  order: readonly string[]
}) {
  const sdk = useServerSDK()
  const language = useLanguage()
  const dialog = useDialog()

  const windows = createMemo(
    () =>
      new Map([
        ["rpm", language.t("quota.strategy.rpm")],
        ["hour", language.t("quota.strategy.hourly")],
        ["five_hour", language.t("usage.go.window.rolling")],
        ["day", language.t("quota.strategy.daily")],
        ["week", language.t("usage.go.window.weekly")],
        ["fable_week", `Fable · ${language.t("usage.go.window.weekly")}`],
        ["month", language.t("usage.go.window.monthly")],
        ["year", language.t("quota.strategy.yearly")],
        ["mcp", language.t("command.category.mcp")],
        ["code_review", language.t("quota.strategy.codeReview")],
      ]),
  )

  const date = (time: number) =>
    new Intl.DateTimeFormat(language.intl(), { dateStyle: "medium", timeStyle: "short" }).format(time)

  const [expanded, expand] = createSignal(false)
  let pending = new AbortController()

  onCleanup(() => pending.abort())

  const [snapshot, actions] = createResource(async () => {
    const location = props.directory ? { directory: props.directory } : undefined
    const options = { signal: AbortSignal.any([pending.signal, AbortSignal.timeout(15000)]) }

    const [cards, integrations] = await Promise.all([
      sdk.api.experimental.usage.subscriptions({ location }, options).then(
        (response) => response.data,
        () => null,
      ),
      sdk.api.integration.list({ location }, options).then(
        (response) => response.data,
        () => [],
      ),
    ])

    const active = (id: string) => activeProviderAccount(integrations.find((item) => item.id === id))

    // Match the stable OpenAI card identity also understood by older servers.
    // Never infer ownership from a display name, card count or dashboard order.
    const openai = providerAccounts(integrations.find((item) => item.id === "openai"))
    const owners = new Map<string, (typeof openai)[number]>()

    if (crypto.subtle && cards?.some((card) => card.providerID === "openai")) {
      await Promise.all(
        openai.map(async (account) => {
          const bytes = new TextEncoder().encode(`ocq-card-v1\0openai\0${account.id}`)
          const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))
          const hash = Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("")

          owners.set(`openai:${hash}`, account)
        }),
      )
    }

    const plans = (["zai", "zhipu"] as const).flatMap((region) => {
      const account = active(region === "zai" ? "zai-coding-plan" : "zhipuai-coding-plan")

      return account?.method === "key" ? [{ region, account, location }] : []
    })

    const accounts = integrations.flatMap((item) => {
      const list = providerAccounts(item)

      return list.length > 1 ? [{ name: item.name, list }] : []
    })

    return {
      cards:
        cards?.map((card) => ({
          ...card,
          banked: card.providerID === "claude-agent" || card.providerID === "anthropic" ? undefined : card.banked,
          owner: card.providerID === "openai" && card.cardID ? owners.get(card.cardID) : undefined,
        })) ?? null,
      account: openai[0],
      plans,
      accounts,
      connected: integrations.filter((item) => providerAccounts(item).length > 0),
    }
  })

  const data = () => (snapshot.state === "ready" || snapshot.state === "refreshing" ? snapshot.latest : undefined)
  const events = props.directory ? sdk.event.location(props.directory) : sdk.event

  createEffect(() => props.onGo(data()?.cards?.some((card) => card.providerID === "opencode-go")))
  createEffect(() => {
    const providers = new Map<string, string>()

    for (const item of data()?.connected ?? []) {
      if (item.id !== "google-antigravity") providers.set(item.id, item.name)
    }

    for (const card of data()?.cards ?? []) {
      if (card.providerID === "google-antigravity") continue
      providers.set(card.providerID, card.providerLabel ?? card.providerID)
    }

    props.onProviders(providers)
  })

  const cards = createMemo(() => {
    const rank = new Map(props.order.map((id, index) => [id, index]))

    return data()?.cards?.toSorted(
      (a, b) => (rank.get(a.providerID) ?? rank.size) - (rank.get(b.providerID) ?? rank.size),
    )
  })

  onCleanup(
    sdk.event.on("credential.switched", (event) => {
      if (
        !["opencode", "opencode-go", "zai-coding-plan", "zhipuai-coding-plan", "openai", "google-ai-plan"].includes(
          event.data.integrationID,
        )
      )
        return

      // Discard the previous account's inventory immediately, including its pending request's view.
      pending.abort()
      pending = new AbortController()
      actions.mutate(undefined)
      void actions.refetch()
    }),
  )

  onCleanup(
    events.on("usage.updated", () => {
      if (expanded() && !snapshot.loading) void actions.refetch()
    }),
  )

  return (
    <details
      class="rounded-xl border border-v2-border-border-base"
      onToggle={(event) => expand(event.currentTarget.open)}
    >
      <summary class="cursor-pointer rounded-xl px-4 py-3 text-13-medium hover:bg-v2-overlay-simple-overlay-hover">
        {language.t("usage.quotaAndUsage")}
        <Show when={data()?.cards?.length}>
          {(count) => (
            <span class="ms-2 text-12-regular text-v2-text-text-muted">{count().toLocaleString(language.intl())}</span>
          )}
        </Show>
      </summary>
      <div class="flex flex-col gap-3 px-3 pb-3">
        <Show when={data()} fallback={<Loader />}>
          <div class="grid grid-cols-[repeat(auto-fit,minmax(min(100%,240px),1fr))] gap-2">
            <For
              each={cards()}
              fallback={
                <p role="status">
                  {data()?.cards === null
                    ? language.t("quota.strategy.loadError")
                    : language.t("quota.strategy.noData", {
                        path: `${language.t("command.category.settings")} → ${language.t("settings.providers.title")}`,
                      })}
                </p>
              }
            >
              {(card) => (
                <section class="flex min-w-0 flex-col gap-2 rounded-lg border border-v2-border-border-base bg-v2-background-bg-layer-02 p-3 text-12-regular [overflow-wrap:anywhere]">
                  <header class="flex items-center gap-2">
                    <ProviderIcon id={card.providerID} width={18} height={18} />
                    <bdi class="min-w-0 flex-1 text-13-medium">{card.providerLabel ?? card.providerID}</bdi>
                    <Show when={card.planLabel}>
                      <bdi class="max-w-[50%] rounded-md border border-v2-border-border-base px-1.5 py-0.5">
                        {card.planLabel}
                      </bdi>
                    </Show>
                  </header>
                  <Show when={card.billing === "metered"}>
                    <span class="text-v2-text-text-muted">{language.t("quota.strategy.metered")}</span>
                  </Show>
                  <Show when={card.owner}>
                    {(owner) => (
                      <span class="[overflow-wrap:anywhere]">
                        <Show when={owner().id === data()?.account?.id}>
                          {language.t("quota.strategy.activeAccount")}:{" "}
                        </Show>
                        <bdi>{owner().label}</bdi>
                      </span>
                    )}
                  </Show>
                  <Show when={card.stale && (card.windows.length > 0 || card.banked)}>
                    <span class="rounded-md bg-[#f4d585]/15 px-2 py-1">{language.t("quota.strategy.stale")}</span>
                  </Show>
                  <For
                    each={card.windows.filter(
                      (item) =>
                        item.kind === "quota" ||
                        item.kind === "rate_limit" ||
                        (item.quantity !== undefined && item.window !== "model_share") ||
                        (item.kind === "budget" && item.remainingPercent !== undefined),
                    )}
                    fallback={
                      <span class="border-t border-v2-border-border-base pt-2 text-v2-text-text-muted">
                        {language.t("quota.strategy.unmeasured")}
                      </span>
                    }
                  >
                    {(item, index) => {
                      const label = () => {
                        const period = windows().get(item.window ?? "")

                        if (card.providerID === "claude-agent" && item.kind === "quota" && item.window === "month")
                          return `${language.t("quota.strategy.extraCredits")} · ${period}`

                        if (
                          (card.providerID === "copilot" || card.providerID === "github-copilot") &&
                          item.kind === "budget"
                        )
                          return language.t("quota.strategy.extraBudget")

                        if (item.kind === "balance" || item.kind === "budget" || item.kind === "spend")
                          return [language.t(`quota.strategy.${item.kind}`), period].filter(Boolean).join(" · ")

                        return (
                          period ??
                          `${language.t("usage.title")} ${new Intl.NumberFormat(language.intl()).format(index() + 1)}`
                        )
                      }

                      return (
                        <div class="flex flex-col gap-1.5 border-t border-v2-border-border-base pt-2">
                          <div class="flex flex-wrap items-baseline justify-between gap-1">
                            <span>{label()}</span>
                            <span class="text-13-medium tabular-nums">
                              <Show when={item.quantity !== undefined}>
                                <bdi>
                                  {item.quantity} {item.unit}
                                </bdi>
                              </Show>
                              <Show when={item.remainingPercent !== undefined || item.quantity === undefined}>
                                {item.quantity !== undefined ? " · " : ""}
                                {language.t("quota.strategy.remaining")}:{" "}
                                {item.remainingPercent === undefined
                                  ? language.t("common.unknown")
                                  : new Intl.NumberFormat(language.intl(), {
                                      style: "percent",
                                      maximumFractionDigits: 1,
                                    }).format(item.remainingPercent / 100)}
                              </Show>
                            </span>
                          </div>
                          <Show when={item.remainingPercent !== undefined}>
                            <div
                              class="h-1.5 overflow-hidden rounded-full bg-v2-border-border-base"
                              role="meter"
                              aria-valuemin={0}
                              aria-valuemax={100}
                              aria-valuenow={item.remainingPercent}
                              aria-label={`${card.providerLabel ?? card.providerID} · ${label()}`}
                            >
                              <div
                                class="h-full rounded-full"
                                style={{
                                  width: `${item.remainingPercent}%`,
                                  background: card.stale
                                    ? "var(--v2-text-text-muted)"
                                    : (item.remainingPercent ?? 0) <= 5
                                      ? "#f2827f"
                                      : (item.remainingPercent ?? 0) <= 20
                                        ? "#f4d585"
                                        : "#72d78c",
                                }}
                              />
                            </div>
                          </Show>
                          <Show when={item.resetsAt}>
                            {(time) => (
                              <span class="text-v2-text-text-muted">
                                {language.t("usage.go.meter.resets", { time: date(time()) })}
                              </span>
                            )}
                          </Show>
                        </div>
                      )
                    }}
                  </For>
                  <Show when={card.providerID === "google-ai-plan"}>
                    <For each={card.windows.filter((item) => item.window === "model_share")}>
                      {(item, index) => (
                        <>
                          <Show when={index() === 0}>
                            <span class="text-v2-text-text-muted">{language.t("quota.strategy.modelShare")}</span>
                          </Show>
                          <div class="flex justify-between gap-2">
                            <bdi class="min-w-0 [overflow-wrap:anywhere]">{item.rowID}</bdi>
                            <bdi>
                              {new Intl.NumberFormat(language.intl(), {
                                style: "percent",
                                maximumFractionDigits: 1,
                              }).format(Number(item.quantity) / 100)}
                            </bdi>
                          </div>
                        </>
                      )}
                    </For>
                  </Show>
                  <Show when={card.banked}>
                    {(bank) => (
                      <>
                        <span>
                          {language.t("quota.strategy.saved")} ·{" "}
                          {language.t("quota.reset.available", { count: bank().count })}
                        </span>
                        <For each={bank().credits}>
                          {(credit, index) => (
                            <div class="flex items-center justify-between gap-3">
                              <span class="min-w-0 text-v2-text-text-muted">
                                {index() + 1}.{" "}
                                {credit.expiresAt === null
                                  ? language.t("quota.reset.noExpiry")
                                  : language.t("quota.reset.expires", {
                                      date:
                                        credit.expiresAt === undefined
                                          ? language.t("common.unknown")
                                          : date(credit.expiresAt),
                                    })}
                              </span>
                              <Show
                                when={
                                  card.owner?.method === "oauth" && card.owner.id === data()?.account?.id && card.owner
                                }
                              >
                                {(account) => (
                                  <Button
                                    variant="neutral"
                                    size="small"
                                    class="shrink-0"
                                    disabled={card.stale || credit.expiresAt === undefined}
                                    aria-label={`${language.t("dialog.model.hint.select")} · Codex · ${account().label} · ${index() + 1}`}
                                    onClick={() => {
                                      const active = account()
                                      const expiresAt = credit.expiresAt

                                      if (expiresAt === undefined) return

                                      const ordinal = bank()
                                        .credits.slice(0, index())
                                        .filter((item) => item.expiresAt === expiresAt).length

                                      const number = index() + 1
                                      void dialog
                                        .push(() => (
                                          <DialogCodexReset
                                            account={active}
                                            directory={props.directory}
                                            choice={{ expiresAt, ordinal }}
                                            number={number}
                                          />
                                        ))
                                        .then(() => actions.refetch())
                                    }}
                                  >
                                    {language.t("dialog.model.hint.select")}
                                  </Button>
                                )}
                              </Show>
                            </div>
                          )}
                        </For>
                      </>
                    )}
                  </Show>
                  <Show
                    when={
                      card.usageURL ??
                      (card.providerID === "claude-agent" || card.providerID === "anthropic"
                        ? "https://claude.ai/settings/usage"
                        : undefined)
                    }
                  >
                    {(url) => (
                      <a
                        class="mt-auto self-start pt-1 text-v2-text-text-muted hover:underline"
                        href={url()}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {language.t("common.open")} ·{" "}
                        {card.providerID === "google-ai-plan" ? "Google One" : (card.providerLabel ?? card.providerID)}{" "}
                        ↗
                      </a>
                    )}
                  </Show>
                </section>
              )}
            </For>
          </div>
          <For each={data()?.accounts}>
            {(group) => (
              <section class="flex flex-col gap-1 rounded-lg border border-v2-border-border-base p-3 text-12-regular [overflow-wrap:anywhere]">
                <strong>{group.name}</strong>
                <span>
                  {language.t("quota.strategy.activeAccount")}: <bdi>{group.list[0]?.label}</bdi>
                </span>
                <span>{language.t("quota.strategy.otherAccounts")}:</span>
                <For each={group.list.slice(1)}>{(account) => <bdi>{account.label}</bdi>}</For>
              </section>
            )}
          </For>
          <For each={data()?.plans}>
            {(plan) => {
              const [requested, request] = createSignal(false)

              const [inventory, load] = createResource(requested, async () => {
                const result = await sdk.api.experimental.usage
                  .glmInventory(
                    {
                      region: plan.region,
                      credentialID: plan.account.id,
                      location: plan.location,
                    },
                    { signal: AbortSignal.timeout(10000) },
                  )
                  .catch(() => undefined)

                return result?.data ?? null
              })

              return (
                <section class="flex flex-col gap-1.5 text-12-regular">
                  <Button
                    variant="neutral"
                    disabled={inventory.loading}
                    onClick={() => (requested() ? void load.refetch() : request(true))}
                  >
                    {plan.region === "zai" ? "Z.ai" : "Zhipu AI"} · {language.t("quota.strategy.saved")} ·{" "}
                    {plan.account.label}
                  </Button>
                  <Show when={requested()}>
                    <Show when={inventory.state === "ready"} fallback={<Loader />}>
                      <Show
                        when={inventory()}
                        fallback={
                          <div role="alert">
                            {language.t("quota.strategy.loadError")}
                            <Button variant="ghost" onClick={() => void load.refetch()}>
                              {language.t("common.retry")}
                            </Button>
                          </div>
                        }
                      >
                        {(cards) => (
                          <>
                            <span>{language.t("quota.reset.glm")}</span>
                            <span>
                              {language.t("quota.reset.available", {
                                count: cards().filter((card) => card.token).length,
                              })}
                            </span>
                            <For each={cards()}>
                              {(card, index) => (
                                <div class="flex items-center justify-between gap-3">
                                  <span class="min-w-0">
                                    {index() + 1}. {windows().get(card.window)} ·{" "}
                                    {card.expiresAt === undefined
                                      ? language.t("quota.reset.glmExpiry")
                                      : language.t("quota.reset.expires", { date: date(card.expiresAt) })}
                                    <span class="block text-v2-text-text-muted">
                                      {card.free === false
                                        ? language.t("quota.reset.glmPaid")
                                        : !card.token
                                          ? language.t("quota.reset.glmBlocked")
                                          : card.free
                                            ? language.t("model.tag.free")
                                            : language.t("quota.reset.glmPrice")}
                                    </span>
                                  </span>
                                  <Button
                                    variant="neutral"
                                    size="small"
                                    class="shrink-0"
                                    disabled={!card.token}
                                    aria-label={`${language.t("dialog.model.hint.select")} · ${plan.account.label} · ${index() + 1} · ${windows().get(card.window)}`}
                                    onClick={() => {
                                      const token = card.token

                                      if (!token) return

                                      const number = index() + 1
                                      void dialog
                                        .push(() => (
                                          <DialogCodexReset
                                            account={plan.account}
                                            region={plan.region}
                                            directory={props.directory}
                                            choice={{ token }}
                                            number={number}
                                          />
                                        ))
                                        .then(() => load.refetch())
                                    }}
                                  >
                                    {language.t("dialog.model.hint.select")}
                                  </Button>
                                </div>
                              )}
                            </For>
                            <Button
                              variant="neutral"
                              onClick={() => {
                                void dialog
                                  .push(() => (
                                    <DialogCodexReset
                                      account={plan.account}
                                      region={plan.region}
                                      directory={props.directory}
                                    />
                                  ))
                                  .then(() => load.refetch())
                              }}
                            >
                              {language.t("quota.reset.check")} · {plan.account.label}
                            </Button>
                          </>
                        )}
                      </Show>
                    </Show>
                  </Show>
                </section>
              )
            }}
          </For>
          <p class="text-12-regular text-v2-text-text-muted">{language.t("quota.strategy.readOnly")}</p>
          <Show when={data()?.account}>
            {(account) => (
              <Show when={account().method === "oauth"}>
                <Button
                  variant="neutral"
                  onClick={() => {
                    const active = account()

                    void dialog
                      .push(() => <DialogCodexReset account={active} directory={props.directory} />)
                      .then(() => actions.refetch())
                  }}
                >
                  {language.t("quota.reset.title")} · {account().label}
                </Button>
              </Show>
            )}
          </Show>
          <Button variant="ghost" disabled={snapshot.loading} onClick={() => void actions.refetch()}>
            {data()?.cards === null ? language.t("common.retry") : language.t("quota.reset.check")}
          </Button>
        </Show>
      </div>
    </details>
  )
}
