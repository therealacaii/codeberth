import { createSignal, onCleanup, onMount, Show } from "solid-js"
import { observeReducedMotion, prefersReducedMotion } from "@opencode/ui/motion"
import { CODEBERTH_WAVE_COLUMNS, CODEBERTH_WAVE_MASK } from "./codeberth-pins"
import "./codeberth-wave.css"

export function CodeberthSquareWave(props: { paused?: boolean; repeat?: boolean; onFinish?: () => void } = {}) {
  const [playing, setPlaying] = createSignal(true)
  let nextWave: ReturnType<typeof setTimeout> | undefined

  const canRepeat = () =>
    document.visibilityState === "visible" && document.hasFocus() && !prefersReducedMotion()

  const finish = () => {
    props.onFinish?.()

    if (!props.repeat) return

    setPlaying(false)

    if (!canRepeat()) return

    nextWave = setTimeout(() => {
      nextWave = undefined

      if (canRepeat()) setPlaying(true)
    }, 3_000 + Math.random() * 2_000)
  }

  onMount(() => {
    if (!props.repeat) return

    const updateVisibility = () => {
      if (canRepeat()) {
        if (nextWave === undefined) setPlaying(true)

        return
      }

      clearTimeout(nextWave)
      nextWave = undefined
      setPlaying(false)
    }

    const stopMotionObserver = observeReducedMotion(updateVisibility)
    window.addEventListener("focus", updateVisibility)
    window.addEventListener("blur", updateVisibility)
    document.addEventListener("visibilitychange", updateVisibility)
    updateVisibility()

    onCleanup(() => {
      clearTimeout(nextWave)
      stopMotionObserver()
      window.removeEventListener("focus", updateVisibility)
      window.removeEventListener("blur", updateVisibility)
      document.removeEventListener("visibilitychange", updateVisibility)
    })
  })

  return (
    <Show when={playing()}>
      <div
        class="codeberth-square-wave pointer-events-none absolute inset-0 overflow-hidden"
        aria-hidden="true"
        data-paused={props.paused ? "" : undefined}
        style={{ "mask-image": CODEBERTH_WAVE_MASK, "--codeberth-wave-columns": CODEBERTH_WAVE_COLUMNS }}
      >
        <div class="codeberth-wave-light absolute inset-0" onAnimationEnd={finish} />
      </div>
    </Show>
  )
}
