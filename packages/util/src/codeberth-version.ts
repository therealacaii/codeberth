export function versionLabel(version: string) {
  return version.replace(/^(\d+\.\d+\.\d+)-codeberth\.(\d+)$/, "$1 ($2)")
}
