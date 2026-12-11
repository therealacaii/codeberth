import type { DesktopNativeLocale } from "./desktop-native"

// Shared by the session menu, the selection toolbar and the built-in side-chat and PR panels.
type Labels = readonly [sideQuestion: string, selection: string, followUp: string, pullRequests: string]

const labels: Record<Exclude<DesktopNativeLocale, "en">, Labels> = {
  ar: ["اسأل في محادثة جانبية", "اسأل عن النص المحدد", "اكتب سؤالًا للمتابعة…", "طلبات السحب"],
  de: ["Im Seitenchat fragen", "Zur Auswahl fragen", "Eine Rückfrage schreiben…", "Pull Requests"],
  es: [
    "Preguntar en el chat lateral",
    "Preguntar sobre la selección",
    "Escribe una pregunta de seguimiento…",
    "Solicitudes de incorporación de cambios",
  ],
  fr: [
    "Poser une question dans le chat latéral",
    "Poser une question sur la sélection",
    "Écrivez une question complémentaire…",
    "Demandes de tirage",
  ],
  hi: ["साइड चैट में पूछें", "चुने हुए टेक्स्ट के बारे में पूछें", "अगला सवाल लिखें…", "पुल अनुरोध"],
  it: [
    "Chiedi nella chat laterale",
    "Chiedi del testo selezionato",
    "Scrivi una domanda di approfondimento…",
    "Richieste di pull",
  ],
  ja: ["サイドチャットで質問", "選択したテキストについて質問", "追加の質問を入力…", "プルリクエスト"],
  ko: ["사이드 채팅에서 질문", "선택한 텍스트에 대해 질문", "추가 질문을 입력하세요…", "풀 리퀘스트"],
  ru: ["Задать вопрос в боковом чате", "Спросить о выделенном", "Напишите уточнение…", "Пул-реквесты"],
  tr: ["Yan sohbette soru sor", "Seçili metin hakkında sor", "Bir takip sorusu yazın…", "Çekme istekleri"],
  uk: ["Запитати в бічному чаті", "Запитати про виділене", "Напишіть уточнення…", "Пул-реквести"],
  zh: ["在侧边聊天中提问", "询问选中的内容", "输入后续问题…", "拉取请求"],
  zht: ["在側邊聊天中提問", "詢問選取的內容", "輸入後續問題…", "提取要求"],
}

export function sideChatActions(locale: Exclude<DesktopNativeLocale, "en">) {
  const [sideQuestion, selection, followUp, pullRequests] = labels[locale]

  return {
    "session.sideQuestion": sideQuestion,
    "session.quote.ask": selection,
    "session.sideQuestion.placeholder": followUp,
    "session.pullRequests": pullRequests,
  }
}
