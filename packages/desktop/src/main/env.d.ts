interface ImportMetaEnv {
  readonly OPENCODE_CODEBERTH_PREVIEW: boolean
  readonly OPENCODE_CHANNEL: string
  readonly OPENCODE_VERSION?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
