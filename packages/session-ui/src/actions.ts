import type { PromptAttachment } from "@opencode/client/promise"
import type { JSX } from "solid-js"

export type SessionUserComment =
  | {
      type?: "file"
      path: string
      comment: string
      origin?: "review" | "file"
      preview?: string
      selection?: {
        side?: "additions" | "deletions"
        startLine: number
        endLine: number
      }
    }
  | {
      /** A comment on something other than file lines, such as an element picked in a page. */
      type: "note"
      comment: string
      label: string
      title?: string
      subtitle?: string
      icon: string
      origin?: string
      href?: string
    }
  | {
      /** Plain text quoted from the session timeline, or from the named source, with an optional comment. */
      type: "quote"
      text: string
      comment?: string
      source?: { label: string; icon: string; panelAnchor?: string }
      messageSource?: { sessionID: string; promptID: string; partID: string }
    }

/** An attachment delivered to the model as a path on the server instead of inline bytes. */
export type SessionUserAttachmentReference = {
  name: string
  mime: string
  path: string
  mentions?: ReadonlyArray<{ start: number; end: number; text: string }>
}

export type SessionUserActions = {
  usageNotice?: (messageID: string) => JSX.Element
  retryFailure?: (messageID: string) => { pending: boolean; run: () => void } | undefined
  openCommentSource?: (comment: SessionUserComment, target?: "review", messageID?: string) => void
  openAttachment?: (file: PromptAttachment) => void
  attachmentMenu?: (file: PromptAttachment | SessionUserAttachmentReference, event: MouseEvent) => void
  /** Opens the model picker, which a budget notice offers when a budget pauses the model in use. */
  chooseModel?: () => void
  revert?: (input: { sessionID: string; messageID: string }) => Promise<void> | void
  /** Starts a new session with the history before this message and its prompt in the composer. */
  fork?: (input: { sessionID: string; messageID: string }) => Promise<void> | void
  /**
   * An input the server has not delivered yet. Like the TUI, a pending steer can move to the queue or be deleted;
   * it shows as waiting only while `steering` behind delivered work or `stranded` by an execution that ended.
   * `sending` is a prompt this client shows before it can send it; it waits without actions until the server has it.
   */
  pending?: {
    status: (messageID: string) => "starting" | "steering" | "stranded" | "queued" | "sending" | undefined
    queue: (input: { sessionID: string; messageID: string }) => Promise<void>
    remove: (input: { sessionID: string; messageID: string }) => Promise<void>
  }
}
