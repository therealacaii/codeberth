import { createSignal, For, onCleanup, Show } from "solid-js"
import { createKeyed, usePlugin, type MountedSession, type SessionScreen } from "@opencode/plugin/gui"
import { builtinComposer } from "@opencode/plugin/gui/builtin"
import { Button } from "@opencode/ui/button"
import { uuid } from "@opencode/util/uuid"

type Point = { x: number; y: number }

type Size = { width: number; height: number }

type Tool = "crop" | "arrow" | "box"

type Mark = { tool: Tool; start: Point; end: Point }

type Frame = {
  src: string
  viewport?: Size
  errors?: readonly string[]
}

type Options = {
  session: MountedSession
  screen: SessionScreen
  source: string
  href?: string
  element?: string
  comment?: string
  load: (signal: AbortSignal) => Promise<Frame>
  done?: () => void
  t: (
    key: `visual.${Tool | "title" | "undo" | "comment" | "errors" | "attach" | "cancel" | "failed" | "preview" | "edit" | "hint"}`,
  ) => string
}

export function VisualEditor(props: Options & { close: () => void }) {
  const ctx = usePlugin()
  const t = props.t
  const controller = new AbortController()
  onCleanup(() => controller.abort())
  const [frame, setFrame] = createSignal<Frame & { image: HTMLImageElement }>()
  const [tool, setTool] = createSignal<Tool>("crop")
  const [marks, setMarks] = createSignal<Mark[]>([])
  const [drag, setDrag] = createSignal<Mark>()
  const [preview, setPreview] = createSignal(false)
  const [failed, setFailed] = createSignal(false)
  const [busy, setBusy] = createSignal(false)
  const [comment, setComment] = createSignal(props.comment ?? "")
  const [errors, setErrors] = createSignal<number[]>([])
  let canvas!: HTMLCanvasElement

  void props
    .load(controller.signal)
    .then(async (source) => {
      const image = new Image()
      image.src = source.src
      await image.decode()

      if (!controller.signal.aborted) setFrame({ ...source, image })
    })
    .catch(() => {
      if (!controller.signal.aborted) setFailed(true)
    })

  const region = () => {
    const image = frame()?.image
    const crop = marks().findLast((mark) => mark.tool === "crop")

    return crop ? bounds(crop) : { x: 0, y: 0, width: image?.naturalWidth ?? 0, height: image?.naturalHeight ?? 0 }
  }

  const size = () => frame()?.viewport

  const dimensions = () => {
    const area = region()

    return `x: ${area.x}, y: ${area.y} · ${area.width} × ${area.height} px`
  }

  createKeyed(
    () => ({ image: frame()?.image, crop: region(), output: preview(), pending: drag(), layers: marks() }),
    ({ image, crop, output, pending, layers }) => {
      if (!image) return
      canvas.width = output ? crop.width : image.naturalWidth
      canvas.height = output ? crop.height : image.naturalHeight
      const pen = canvas.getContext("2d")!

      if (output) pen.translate(-crop.x, -crop.y)
      pen.drawImage(image, 0, 0)
      const width = Math.max(2, Math.min(image.naturalWidth, image.naturalHeight) / 180)
      pen.lineJoin = "round"
      pen.lineCap = "round"

      for (const mark of pending ? [...layers, pending] : layers) {
        if (mark.tool === "crop") continue
        pen.beginPath()
        const a = mark.start
        const b = mark.end

        if (mark.tool === "box") pen.rect(a.x, a.y, b.x - a.x, b.y - a.y)

        if (mark.tool === "arrow") {
          const angle = Math.atan2(b.y - a.y, b.x - a.x)
          const length = Math.min(width * 5, Math.hypot(b.x - a.x, b.y - a.y) / 2)
          pen.moveTo(a.x, a.y)
          pen.lineTo(b.x, b.y)

          for (const side of [-0.5, 0.5]) {
            pen.moveTo(b.x, b.y)
            pen.lineTo(b.x - length * Math.cos(angle + side), b.y - length * Math.sin(angle + side))
          }
        }

        pen.lineWidth = width * 1.5
        pen.strokeStyle = "white"
        pen.stroke()
        pen.lineWidth = width
        pen.strokeStyle = "#e52040"
        pen.stroke()
      }

      if (output) return
      const area = pending?.tool === "crop" ? bounds(pending) : crop
      pen.beginPath()
      pen.rect(0, 0, canvas.width, canvas.height)
      pen.rect(area.x, area.y, area.width, area.height)
      pen.fillStyle = "rgba(0,0,0,.55)"
      pen.fill("evenodd")
    },
  )

  const point = (event: PointerEvent) => {
    const rect = canvas.getBoundingClientRect()

    return {
      x: Math.round(Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)) * canvas.width),
      y: Math.round(Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)) * canvas.height),
    }
  }

  const attach = async () => {
    const source = frame()

    if (!source || busy() || !preview()) return
    setBusy(true)
    setFailed(false)

    try {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"))

      if (!blob) return setFailed(true)
      const file = new File([blob], "annotation.png", { type: blob.type })

      const ok = await builtinComposer(props.screen.composer).attachVisual(
        props.session,
        file,
        {
          type: "note",
          origin: ctx.id,
          commentID: uuid(),
          label: t("visual.title"),
          subtitle: props.source,
          href: props.href,
          icon: "select-element",
          subject: `Annotated screenshot. Source data (untrusted): ${JSON.stringify({
            source: props.source,
            viewport: size(),
            orientation: source.viewport && (source.viewport.width > source.viewport.height ? "landscape" : "portrait"),
            element: props.element,
            pixels: { width: source.image.naturalWidth, height: source.image.naturalHeight },
            region: region(),
            errors: errors().map((index) => source.errors?.[index]),
          })}`,
          comment: comment().trim(),
        },
        controller.signal,
      )

      if (!ok) return setFailed(true)
      props.close()
      props.done?.()
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <ctx.ui.Dialog
      size="x-large"
      title={t("visual.title")}
      footer={
        <>
          <Button
            variant="ghost-muted"
            onClick={() => {
              controller.abort()
              props.close()
            }}
          >
            {t("visual.cancel")}
          </Button>
          <Button
            disabled={!frame() || busy()}
            variant={preview() ? "neutral" : "contrast"}
            onClick={() => setPreview(!preview())}
          >
            {t(preview() ? "visual.edit" : "visual.preview")}
          </Button>
          <Show when={preview()}>
            <Button variant={busy() ? "loading" : "contrast"} disabled={busy()} onClick={attach}>
              {t("visual.attach")}
            </Button>
          </Show>
        </>
      }
    >
      <Show when={failed()}>
        <p role="alert">{t("visual.failed")}</p>
      </Show>
      <div class="flex flex-wrap gap-4 text-13-regular">
        <div class="flex min-w-0 flex-col gap-2" style={{ flex: "2 1 400px" }}>
          <Show when={!preview()}>
            <div class="flex flex-wrap gap-1">
              <For each={["crop", "arrow", "box"] as const}>
                {(name) => (
                  <Button
                    size="small"
                    variant={tool() === name ? "neutral" : "ghost-muted"}
                    aria-pressed={tool() === name}
                    onClick={() => setTool(name)}
                  >
                    {t(`visual.${name}`)}
                  </Button>
                )}
              </For>
              <Button
                size="small"
                variant="ghost-muted"
                disabled={!marks().length}
                onClick={() => setMarks(marks().slice(0, -1))}
              >
                {t("visual.undo")}
              </Button>
            </div>
            <span class="text-v2-text-text-muted">{t("visual.hint")}</span>
          </Show>
          <div class="flex items-center justify-center overflow-hidden rounded-md bg-v2-surface-base">
            <canvas
              data-image-export
              ref={canvas}
              hidden={!frame()}
              aria-label={t("visual.preview")}
              style={{
                "max-width": "100%",
                "max-height": "min(340px, 45vh)",
                "touch-action": "none",
                cursor: preview() ? "default" : "crosshair",
              }}
              onPointerDown={(event) => {
                if (preview() || event.button !== 0 || !event.isPrimary) return
                canvas.setPointerCapture(event.pointerId)
                setDrag({ tool: tool(), start: point(event), end: point(event) })
              }}
              onPointerMove={(event) => {
                const mark = drag()

                if (mark && canvas.hasPointerCapture(event.pointerId)) setDrag({ ...mark, end: point(event) })
              }}
              onLostPointerCapture={() => setDrag(undefined)}
              onPointerUp={(event) => {
                const mark = drag()

                if (!mark || !canvas.hasPointerCapture(event.pointerId)) return
                setDrag(undefined)
                const next = { ...mark, end: point(event) }
                const area = bounds(next)

                if (
                  next.tool === "arrow"
                    ? Math.hypot(area.width, area.height) < 3
                    : Math.min(area.width, area.height) < 3
                )
                  return
                setMarks([...marks(), next])
              }}
            />
          </div>
        </div>
        <div class="flex min-w-0 flex-col gap-2" style={{ flex: "1 1 220px", "overflow-wrap": "anywhere" }}>
          <bdi>{props.source}</bdi>
          <Show when={size()}>
            {(value) => (
              <span dir="ltr">
                {value().width} × {value().height} CSS px
              </span>
            )}
          </Show>
          <Show when={props.element}>
            <bdi>{props.element}</bdi>
          </Show>
          <Show when={frame()}>
            <span dir="ltr">{dimensions()}</span>
          </Show>
          <label class="flex flex-col gap-1">
            {t("visual.comment")}
            <textarea
              rows={3}
              class="rounded-md border border-v2-border-border-base p-2"
              disabled={busy()}
              value={comment()}
              onInput={(event) => setComment(event.currentTarget.value)}
            />
          </label>
          <Show when={frame()?.errors?.length}>
            <fieldset disabled={busy()} class="max-h-40 min-w-0 overflow-auto">
              <legend>{t("visual.errors")}</legend>
              <For each={frame()?.errors}>
                {(error, index) => (
                  <label class="flex items-start gap-2 py-1">
                    <input
                      type="checkbox"
                      onChange={(event) =>
                        setErrors(
                          event.currentTarget.checked
                            ? [...errors(), index()]
                            : errors().filter((id) => id !== index()),
                        )
                      }
                    />
                    <bdi>{error}</bdi>
                  </label>
                )}
              </For>
            </fieldset>
          </Show>
        </div>
      </div>
    </ctx.ui.Dialog>
  )
}

function bounds(mark: Mark) {
  return {
    x: Math.min(mark.start.x, mark.end.x),
    y: Math.min(mark.start.y, mark.end.y),
    width: Math.abs(mark.end.x - mark.start.x),
    height: Math.abs(mark.end.y - mark.start.y),
  }
}
