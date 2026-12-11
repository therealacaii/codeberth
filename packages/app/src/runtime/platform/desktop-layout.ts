import { createMediaQuery } from "@solid-primitives/media"
import { isCodeberth } from "@/runtime/brand"
import { usePlatform } from "./platform"

export function useDesktopLayout() {
  const platform = usePlatform()

  if (isCodeberth && platform.platform === "desktop") return () => true

  return createMediaQuery("(min-width: 768px)")
}
