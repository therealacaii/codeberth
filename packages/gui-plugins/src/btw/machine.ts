export type BtwFile = { readonly name: string; readonly mime: string; readonly data: string }

export type BtwChatModel = {
  readonly providerID: string
  readonly id: string
  readonly variant?: string
}

/** One chat as the session store keeps it. */
export type BtwSavedTurn = {
  readonly files?: readonly BtwFile[]
  readonly question: string
  readonly quote?: string
  readonly answer?: string
  readonly stopped?: boolean
  readonly agent?: string
  readonly model?: BtwChatModel
  readonly created?: number
  readonly duration?: number
}

export type BtwSavedChat = BtwSavedTurn & {
  readonly id: string
  readonly followUps?: readonly BtwSavedTurn[]
}

type AnsweredTurn = ChatInfo & { readonly answer: string; readonly duration?: number }

type ChatInfo = {
  readonly files?: readonly BtwFile[]
  readonly question: string
  readonly quote?: string
  readonly created?: number
  readonly agent?: string
  readonly model?: BtwChatModel
}

type ActiveTurn = ChatInfo & { readonly history?: readonly AnsweredTurn[] }

/**
 * Why a chat has no answer. `interrupted` is a stored chat without an answer: a reload, closed session or disposed
 * plugin abandoned its request. `empty` is a reply without visible text (a tool call or reasoning only).
 */
export type BtwFailure =
  | { readonly reason: "stopped" }
  | { readonly reason: "interrupted" }
  | { readonly reason: "empty" }
  | { readonly reason: "error"; readonly message?: string; readonly recoverable?: boolean }

/**
 * A chat this plugin instance asked or retried. Chats it never touched are read from the session store, so a chat
 * shows its question, failure and Retry before the store loads.
 */
export type BtwChat =
  | (ActiveTurn & { readonly status: "running"; readonly attempt: number; readonly started: number })
  | (ActiveTurn & { readonly status: "answered"; readonly answer: string; readonly duration: number })
  | (ActiveTurn & { readonly status: "failed"; readonly failure: BtwFailure })

/** `issued` is the last attempt id handed out; chats are keyed by session key, then chat id. */
export type BtwState =
  | {
      readonly status: "active"
      readonly issued: number
      readonly sessions: ReadonlyMap<string, ReadonlyMap<string, BtwChat>>
    }
  | { readonly status: "disposed" }

type ActiveState = Extract<BtwState, { status: "active" }>

export type BtwEvent =
  | {
      readonly type: "chat.asked"
      readonly sessionKey: string
      readonly id: string
      readonly question: string
      readonly quote?: string
      readonly created: number
      readonly agent?: string
      readonly model?: BtwChatModel
    }
  | {
      readonly type: "chat.continued"
      readonly quote?: string
      readonly queuedID?: string
      readonly files?: readonly BtwFile[]
      readonly sessionKey: string
      readonly id: string
      readonly question: string
      readonly created: number
      readonly saved?: BtwSavedChat
      readonly agent?: string
      readonly model?: BtwChatModel
    }
  | {
      readonly type: "chat.retried"
      readonly sessionKey: string
      readonly id: string
      readonly now: number
      /** The stored chat, once the session store has loaded. */
      readonly saved?: BtwSavedChat
      readonly agent?: string
      readonly model?: BtwChatModel
    }
  | {
      readonly type: "generate.succeeded"
      readonly sessionKey: string
      readonly id: string
      readonly attempt: number
      readonly text: string
      readonly now: number
    }
  | {
      readonly type: "generate.failed"
      readonly recoverable?: boolean
      readonly sessionKey: string
      readonly id: string
      readonly attempt: number
      readonly message?: string
    }
  | { readonly type: "chat.stopped"; readonly sessionKey: string; readonly id: string }
  | { readonly type: "chat.removed"; readonly sessionKey: string; readonly id: string }
  | { readonly type: "sessions.pruned"; readonly keep: ReadonlySet<string> }
  | { readonly type: "disposed" }

/** Effects act on the session of the event that caused them. */
export type BtwEffect =
  | {
      readonly type: "persist-question"
      readonly id: string
      readonly question: string
      readonly quote?: string
      readonly created: number
      readonly agent?: string
      readonly model?: BtwChatModel
    }
  | { readonly type: "open-tab"; readonly id: string }
  | { readonly type: "persist-follow-up"; readonly id: string; readonly turn: BtwSavedTurn; readonly queuedID?: string }
  | { readonly type: "persist-stop"; readonly id: string; readonly stopped: boolean }
  | {
      readonly type: "generate"
      readonly files?: readonly BtwFile[]
      readonly id: string
      readonly attempt: number
      readonly question: string
      readonly quote?: string
      readonly history?: readonly AnsweredTurn[]
    }
  | {
      readonly type: "persist-answer"
      readonly id: string
      readonly answer: string
      readonly duration: number
      readonly agent?: string
      readonly model?: BtwChatModel
      readonly followUp?: true
    }
  | { readonly type: "delete-chat"; readonly id: string }
  /** Ends the attempt's request, if it still runs. */
  | { readonly type: "abort"; readonly attempt: number }

export type BtwTransition = {
  readonly state: BtwState
  readonly effects: readonly BtwEffect[]
}

export function createBtwState(): BtwState {
  return { status: "active", issued: 0, sessions: new Map() }
}

export function transitionBtw(state: BtwState, event: BtwEvent): BtwTransition {
  if (state.status === "disposed") return next(state)

  if (event.type === "disposed") {
    return next({ status: "disposed" }, [...state.sessions.values()].flatMap(aborts))
  }

  if (event.type === "chat.asked") return asked(state, event)

  if (event.type === "chat.continued") return continued(state, event)

  if (event.type === "chat.retried") return retried(state, event)

  if (event.type === "chat.removed") return removed(state, event.sessionKey, event.id)

  if (event.type === "sessions.pruned") return pruned(state, event.keep)

  const chat = state.sessions.get(event.sessionKey)?.get(event.id)

  if (chat?.status !== "running" || (event.type !== "chat.stopped" && chat.attempt !== event.attempt))
    return next(state)

  const info = {
    ...(chat.files && { files: chat.files }),
    question: chat.question,
    quote: chat.quote,
    created: chat.created,
    agent: chat.agent,
    model: chat.model,
    ...(chat.history && { history: chat.history }),
  }

  const abort: BtwEffect = { type: "abort", attempt: chat.attempt }

  if (event.type === "chat.stopped") {
    return next(put(state, event.sessionKey, event.id, { ...info, status: "failed", failure: { reason: "stopped" } }), [
      abort,
      { type: "persist-stop", id: event.id, stopped: true },
    ])
  }

  if (event.type === "generate.failed") {
    const failure: BtwFailure = {
      reason: "error",
      message: event.message?.trim() || undefined,
      ...(event.recoverable && { recoverable: true }),
    }

    return next(put(state, event.sessionKey, event.id, { ...info, status: "failed", failure }), [abort])
  }

  const answer = event.text.trim()

  // A reply without visible text is a failure the user can retry, not an empty answer.
  if (!answer) {
    return next(put(state, event.sessionKey, event.id, { ...info, status: "failed", failure: { reason: "empty" } }), [
      abort,
    ])
  }

  const duration = Math.max(0, event.now - chat.started)

  return next(put(state, event.sessionKey, event.id, { ...info, status: "answered", answer, duration }), [
    abort,
    {
      type: "persist-answer",
      id: event.id,
      answer,
      duration,
      agent: chat.agent,
      model: chat.model,
      ...(chat.history && { followUp: true }),
    },
  ])
}

export type BtwTabView =
  | { readonly status: "loading" }
  | { readonly status: "missing" }
  | { readonly status: "ready"; readonly question: string }

export type BtwChatView =
  | { readonly phase: "loading" }
  | { readonly phase: "missing" }
  | (ActiveTurn & { readonly phase: "running" })
  | (ActiveTurn & { readonly phase: "failed"; readonly failure: BtwFailure })
  | (ActiveTurn & { readonly phase: "answered"; readonly answer: string; readonly duration?: number })

/** What a chat's tab shows. `saved` is the session store's chats, undefined until it loads. */
export function btwTabView(
  state: BtwState,
  saved: readonly BtwSavedChat[] | undefined,
  sessionKey: string,
  id: string,
): BtwTabView {
  const live = liveChat(state, sessionKey, id)
  const question = live?.history?.[0]?.question ?? live?.question ?? saved?.find((item) => item.id === id)?.question

  if (question !== undefined) return { status: "ready", question }

  return saved ? { status: "missing" } : { status: "loading" }
}

/** What a chat's panel shows. `saved` is the session store's chats, undefined until it loads. */
export function btwChatView(
  state: BtwState,
  saved: readonly BtwSavedChat[] | undefined,
  sessionKey: string,
  id: string,
): BtwChatView {
  const live = liveChat(state, sessionKey, id)

  if (live) {
    const info = {
      ...(live.files && { files: live.files }),
      question: live.question,
      quote: live.quote,
      created: live.created,
      agent: live.agent,
      model: live.model,
      ...(live.history && { history: live.history }),
    }

    if (live.status === "running") return { ...info, phase: "running" }

    if (live.status === "failed") return { ...info, phase: "failed", failure: live.failure }

    return { ...info, phase: "answered", answer: live.answer, duration: live.duration }
  }

  if (!saved) return { phase: "loading" }
  const stored = saved.find((item) => item.id === id)

  if (!stored) return { phase: "missing" }

  const { turn, history } = restore(stored)
  const info = { ...turnInfo(turn), ...(history && { history }) }
  const answer = turn.answer?.trim()

  if (answer) return { ...info, phase: "answered", answer, duration: turn.duration }

  if (turn.stopped) return { ...info, phase: "failed", failure: { reason: "stopped" } }

  // Builds before this machine stored a blank reply as the answer.
  return { ...info, phase: "failed", failure: { reason: turn.answer === undefined ? "interrupted" : "empty" } }
}

function turnInfo(turn: ChatInfo) {
  return {
    ...(turn.files && { files: turn.files }),
    question: turn.question,
    quote: turn.quote,
    created: turn.created,
    agent: turn.agent,
    model: turn.model,
  }
}

function restore(chat: BtwSavedChat) {
  if (!chat.followUps?.length) return { turn: chat }
  const turns = [chat, ...chat.followUps]

  const history = turns.slice(0, -1).flatMap((turn) => {
    const answer = turn.answer?.trim()

    return answer ? [{ ...turnInfo(turn), answer, duration: turn.duration }] : []
  })

  return { turn: turns[turns.length - 1], history }
}

function asked(state: ActiveState, event: Extract<BtwEvent, { type: "chat.asked" }>) {
  const question = event.question.trim()

  if (!question || state.sessions.get(event.sessionKey)?.has(event.id)) return next(state)
  const attempt = state.issued + 1
  const info = { question, quote: event.quote, created: event.created, agent: event.agent, model: event.model }

  return next(
    put({ ...state, issued: attempt }, event.sessionKey, event.id, {
      ...info,
      status: "running",
      attempt,
      started: event.created,
    }),
    [
      { type: "persist-question", id: event.id, ...info },
      { type: "open-tab", id: event.id },
      { type: "generate", id: event.id, attempt, question, quote: event.quote },
    ],
  )
}

function continued(state: ActiveState, event: Extract<BtwEvent, { type: "chat.continued" }>) {
  const question = event.question.trim()

  if (!question) return next(state)
  const current = btwChatView(state, event.saved && [event.saved], event.sessionKey, event.id)

  if (current.phase !== "answered") return next(state)

  const history = [
    ...(current.history ?? []),
    { ...turnInfo(current), answer: current.answer, duration: current.duration },
  ]

  const turn = {
    ...(event.quote && { quote: event.quote }),
    ...(event.files?.length && { files: event.files }),
    question,
    created: event.created,
    agent: event.agent ?? current.agent,
    model: event.model ?? current.model,
  }

  const attempt = state.issued + 1

  return next(
    put({ ...state, issued: attempt }, event.sessionKey, event.id, {
      ...turn,
      history,
      status: "running",
      attempt,
      started: event.created,
    }),
    [
      { type: "persist-follow-up", id: event.id, turn, ...(event.queuedID && { queuedID: event.queuedID }) },
      {
        type: "generate",
        id: event.id,
        attempt,
        question,
        history,
        quote: turn.quote,
        ...(turn.files && { files: turn.files }),
      },
    ],
  )
}

// A stored chat this instance never asked (one restored after a reload) is retryable once the store has loaded.
function retried(state: ActiveState, event: Extract<BtwEvent, { type: "chat.retried" }>) {
  const live = state.sessions.get(event.sessionKey)?.get(event.id)
  const stored = event.saved && restore(event.saved)
  const chat = live ?? (stored?.turn.answer?.trim() ? undefined : stored?.turn)

  if (!chat || (live && live.status !== "failed")) return next(state)
  const history = live?.history ?? stored?.history
  const stopped = live?.status === "failed" ? live.failure.reason === "stopped" : stored?.turn.stopped
  const attempt = state.issued + 1

  return next(
    put({ ...state, issued: attempt }, event.sessionKey, event.id, {
      status: "running",
      attempt,
      started: event.now,
      ...(chat.files && { files: chat.files }),
      question: chat.question,
      quote: chat.quote,
      created: chat.created,
      agent: event.agent ?? chat.agent,
      model: event.model ?? chat.model,
      ...(history && { history }),
    }),
    [
      ...(stopped ? [{ type: "persist-stop" as const, id: event.id, stopped: false }] : []),
      {
        type: "generate",
        id: event.id,
        attempt,
        ...(chat.files && { files: chat.files }),
        question: chat.question,
        quote: chat.quote,
        ...(history && { history }),
      },
    ],
  )
}

function removed(state: ActiveState, sessionKey: string, id: string) {
  const chats = state.sessions.get(sessionKey)
  const chat = chats?.get(id)
  const remove: BtwEffect = { type: "delete-chat", id }

  if (!chats || !chat) return next(state, [remove])
  const rest = new Map(chats)
  rest.delete(id)
  const sessions = new Map(state.sessions)

  if (rest.size === 0) sessions.delete(sessionKey)

  if (rest.size > 0) sessions.set(sessionKey, rest)

  return next(
    { ...state, sessions },
    chat.status === "running" ? [{ type: "abort", attempt: chat.attempt }, remove] : [remove],
  )
}

// A closed session's requests end; its stored chats without an answer read as interrupted when it opens again.
function pruned(state: ActiveState, keep: ReadonlySet<string>) {
  const gone = [...state.sessions.keys()].filter((key) => !keep.has(key))

  if (gone.length === 0) return next(state)

  return next(
    { ...state, sessions: new Map([...state.sessions].filter(([key]) => keep.has(key))) },
    gone.flatMap((key) => aborts(state.sessions.get(key) ?? new Map())),
  )
}

function aborts(chats: ReadonlyMap<string, BtwChat>): BtwEffect[] {
  return [...chats.values()].flatMap((chat): BtwEffect[] =>
    chat.status === "running" ? [{ type: "abort", attempt: chat.attempt }] : [],
  )
}

function liveChat(state: BtwState, sessionKey: string, id: string) {
  return state.status === "active" ? state.sessions.get(sessionKey)?.get(id) : undefined
}

function put(state: ActiveState, sessionKey: string, id: string, chat: BtwChat): ActiveState {
  const sessions = new Map(state.sessions)
  sessions.set(sessionKey, new Map(state.sessions.get(sessionKey)).set(id, chat))

  return { ...state, sessions }
}

function next(state: BtwState, effects: readonly BtwEffect[] = []): BtwTransition {
  return { state, effects }
}
