import type { UsageLimits } from "@opencode/schema/usage-limits"
import { hasProviderIcon, ProviderIcon } from "@opencode/ui/provider-icon"
import { Show } from "solid-js"

export function ConnectionIcon(props: { connection: UsageLimits.Connection; size: number }) {
  const provider = () => props.connection.providerID ?? props.connection.integrationID
  const initial = () => Array.from(props.connection.name.trim() || provider())[0]?.toUpperCase()

  return (
    <Show
      when={hasProviderIcon(provider()) || provider() === "google-antigravity"}
      fallback={
        <bdi class="text-12-medium" aria-hidden="true">
          {initial()}
        </bdi>
      }
    >
      <ProviderIcon id={provider()} width={props.size} height={props.size} />
    </Show>
  )
}
