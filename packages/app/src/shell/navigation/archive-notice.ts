import { useNavigate } from "@solidjs/router"
import { useLanguage } from "@/runtime/i18n/language"
import { showToast } from "@/shell/notifications/toast"

export function useArchiveNotice() {
  const navigate = useNavigate()
  const language = useLanguage()

  return (title: string, restore: () => void) =>
    showToast({
      title: language.t("navigation.announce.archived", { title }),
      actions: [
        { label: language.t("desktop.menu.undo"), onClick: restore },
        { label: language.t("library.openArchive"), onClick: () => navigate("/?library=archive") },
      ],
    })
}
