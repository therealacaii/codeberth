import { Icon } from "@opencode/ui/icon"
import { useLanguage } from "@/runtime/i18n/language"
import { useGlobal } from "@/runtime/server/runtime"

export function RepositoryMarks(props: { name: string }) {
  const repo = useGlobal().repositories
  const language = useLanguage()
  const favorite = () => !!repo.state.favorites?.[props.name.toLowerCase()]
  const pinned = () => repo.pinRank(props.name) !== undefined
  const star = () => language.t(favorite() ? "dialog.model.unfavorite" : "dialog.model.favorite")
  const pin = () => language.t(pinned() ? "sidebar.recent.unpin" : "sidebar.recent.pin")

  const style =
    "flex size-7 items-center justify-center rounded-md text-v2-icon-icon-muted hover:bg-v2-overlay-simple-overlay-hover"

  return (
    <div class="flex shrink-0">
      <button
        class={`${style} aria-pressed:text-v2-state-fg-warning`}
        title={star()}
        aria-label={`${star()} · ${props.name}`}
        aria-pressed={favorite()}
        onClick={() => repo.toggle("favorites", props.name)}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path
            d="M8 1.25 10.1 5.55 14.85 6.25 11.4 9.6 12.22 14.3 8 12.08 3.78 14.3 4.6 9.6 1.15 6.25 5.9 5.55Z"
            fill={favorite() ? "currentColor" : "none"}
            stroke="currentColor"
            stroke-linejoin="round"
            stroke-width="1.25"
          />
        </svg>
      </button>
      <button
        class={`${style} aria-pressed:bg-v2-overlay-simple-overlay-hover aria-pressed:text-v2-text-text-base`}
        title={pin()}
        aria-label={`${pin()} · ${props.name}`}
        aria-pressed={pinned()}
        onClick={() => repo.toggle("pinned", props.name)}
      >
        <Icon name="pin" />
      </button>
    </div>
  )
}
