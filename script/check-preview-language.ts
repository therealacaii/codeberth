import ts from "typescript"

const base = "v2.5.0"
const catalogPath = /^packages\/(?:app\/src\/runtime\/i18n|ui\/src\/i18n|gui-plugins\/src\/[^/]+\/i18n)\/(?:en|ru)\.ts$/
const identifiers = /^(?:OpenCode|Go|Git|GitHub|Codex|Claude Code|API|CI|ID|MCP|PR|SSH|URL|\/btw)$/
const changed = Bun.spawnSync(["git", "diff", "--name-only", base, "--"])
const untracked = Bun.spawnSync(["git", "ls-files", "--others", "--exclude-standard"])

if (changed.exitCode !== 0 || untracked.exitCode !== 0) {
  throw new Error(`Не удалось сравнить словари с ${base}. Запустите проверку из корня проекта.`)
}

const paths = new Set(
  [changed.stdout.toString(), untracked.stdout.toString()]
    .flatMap((output) => output.split("\n"))
    .filter((path) => catalogPath.test(path))
    .map((path) => path.replace(/\/ru\.ts$/, "/en.ts")),
)

const missing: string[] = []
const mismatched: string[] = []

for (const english of paths) {
  const russian = english.replace(/\/en\.ts$/, "/ru.ts")
  const current = await read(english)
  const translated = await read(russian)
  const original = baseline(english)
  const originalRussian = baseline(russian)

  for (const [key, value] of current) {
    const translation = translated.get(key)

    if (original.get(key) === value && originalRussian.get(key) === translation) continue
    if (!translation || (missingRussian(translation) && !(translation === value && /^https:\/\/\S+$/.test(value)))) {
      missing.push(`${russian}: ${key}`)
    }
    if (translation && parameters(value) !== parameters(translation)) {
      mismatched.push(`${russian}: ${key}`)
    }

    const plural = key.replace(/\.(?:one|other)$/, "")

    if (plural === key || !current.has(`${plural}.one`) || !current.has(`${plural}.other`)) continue

    for (const category of ["one", "few", "many", "other"]) {
      const variant = `${plural}.${category}`
      const text = translated.get(variant)

      if (!text || missingRussian(text)) missing.push(`${russian}: ${variant}`)

      const source = current.get(variant) ?? current.get(`${plural}.other`)

      if (text && source && parameters(source) !== parameters(text)) mismatched.push(`${russian}: ${variant}`)
    }
  }
}

function missingRussian(value: string) {
  const text = value.replace(/\{\{[^}]+\}\}/g, "").trim()

  return !value.trim() || (/[a-z]/i.test(text) && !/\p{Script=Cyrillic}/u.test(text) && !identifiers.test(text))
}

function parameters(text: string) {
  const names = new Set(Array.from(text.matchAll(/\{\{\s*([\w.-]+)\s*\}\}/g), (match) => match[1]))

  return [...names].sort().join(",")
}

if (missing.length) {
  console.error(`Нет русского перевода:\n${[...new Set(missing)].join("\n")}`)
  process.exitCode = 1
}

if (mismatched.length) {
  console.error(`Параметры перевода не совпадают с исходным текстом:\n${[...new Set(mismatched)].join("\n")}`)
  process.exitCode = 1
}

async function read(path: string) {
  const file = Bun.file(path)

  return catalog(path, (await file.exists()) ? await file.text() : "")
}

function baseline(path: string) {
  const result = Bun.spawnSync(["git", "show", `${base}:${path}`])

  return catalog(path, result.exitCode === 0 ? result.stdout.toString() : "")
}

function catalog(path: string, text: string) {
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest)
  const entries = new Map<string, string>()

  const walk = (node: ts.Node) => {
    if (ts.isPropertyAssignment(node) && ts.isStringLiteralLike(node.initializer)) {
      if (ts.isStringLiteralLike(node.name) || ts.isIdentifier(node.name)) {
        entries.set(node.name.text, node.initializer.text)
      }
    }

    ts.forEachChild(node, walk)
  }

  walk(source)

  return entries
}
