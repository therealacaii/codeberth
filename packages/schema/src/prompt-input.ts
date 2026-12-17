export * as PromptInput from "./prompt-input.js"

import { Schema } from "effect"
import { AgentAttachment, FileSource, PromptMention } from "./prompt.js"
import { optional } from "./schema.js"
import { Skill } from "./skill.js"
import { UsageLimits } from "./usage-limits.js"

const WorkMode = Schema.Literals(["off", "auto", "always"])
export const Work = Schema.Struct({
  plan: WorkMode,
  tasks: WorkMode,
  artifacts: WorkMode,
  approved: Schema.String.check(Schema.isMaxLength(12000)).pipe(optional),
})
export type Work = typeof Work.Type

export const Folder = Schema.Struct({
  projectID: Schema.String,
  work: Work.pipe(optional),
  instructions: Schema.String.check(Schema.isMaxLength(2000)).pipe(optional),
  goal: Schema.String.check(Schema.isMaxLength(600)).pipe(optional),
  memory: Schema.String.check(Schema.isMaxLength(3000)).pipe(optional),
  materials: Schema.String.check(Schema.isMaxLength(2000)).pipe(optional),
  profile: UsageLimits.Profile.pipe(optional),
})
export type Folder = typeof Folder.Type

export interface FileAttachment extends Schema.Schema.Type<typeof FileAttachment> {}
export const FileAttachment = Schema.Struct({
  uri: Schema.String.annotate({
    description:
      "A file: URL on the server (a file, a directory, or ?start=N&end=M for lines of a text file), a data: URL, or a media: ref from a message. Up to 20 MB.",
  }),
  // Source metadata does not require reopening the original file.
  source: FileSource.pipe(optional),
  name: Schema.String.pipe(optional),
  description: Schema.String.pipe(optional),
  mention: PromptMention.pipe(optional),
}).annotate({ identifier: "PromptInput.FileAttachment" })

export interface Prompt extends Schema.Schema.Type<typeof Prompt> {}
export interface SkillAttachment extends Schema.Schema.Type<typeof SkillAttachment> {}
export const SkillAttachment = Schema.Struct({
  id: Skill.ID,
  mention: PromptMention.pipe(optional),
}).annotate({ identifier: "PromptInput.SkillAttachment" })

export const Prompt = Schema.Struct({
  text: Schema.String,
  files: Schema.Array(FileAttachment).pipe(optional),
  agents: Schema.Array(AgentAttachment).pipe(optional),
  skills: Schema.Array(SkillAttachment).pipe(optional),
}).annotate({ identifier: "PromptInput" })
