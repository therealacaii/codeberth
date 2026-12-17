export type Section = "issues" | "changes" | "reviews" | "checks"

export type Forge = {
  host: string
  change: "PR" | "MR"
  paths: Partial<Record<Section, string>>
}

export const github: Forge = {
  host: "github.com",
  change: "PR",
  paths: {
    issues: "issues",
    changes: "pulls",
    reviews: "pulls?q=is%3Apr+is%3Aopen+review-requested%3A%40me",
    checks: "actions",
  },
}

export function repositoryLink(href: string) {
  const url = URL.parse(href)

  if (!url || url.origin !== "https://github.com" || url.username || url.password || url.search || url.hash) return

  const match =
    /^\/([\w-]+\/[\w.-]+)\/(pulls|issues|pull|actions)(?:\/(runs\/)?([1-9]\d{0,14})(?:\/job\/([1-9]\d{0,14}))?)?\/?$/.exec(
      url.pathname,
    )

  if (!match) return
  const [, name, section, runs, number, job] = match

  if (
    (section === "pull" && !number) ||
    (section === "pulls" && number) ||
    (job && !runs) ||
    (runs && section !== "actions") ||
    (section === "actions" && number && !runs)
  )
    return

  return {
    name,
    kind: section === "issues" ? ("issues" as const) : ("changes" as const),
    actions: section === "actions",
    number: number && !runs ? Number(number) : undefined,
    run: runs ? Number(number) : undefined,
    job: job ? Number(job) : undefined,
  }
}

export function repositoryURL(service: Forge, name: string) {
  return `https://${service.host}/${name}`
}

export function destinations(service: Forge) {
  const labels = {
    issues: "repositories.issues",
    changes: service.change === "PR" ? "repositories.pulls" : "repositories.merges",
    reviews: "repositories.reviews",
    checks: "repositories.checks",
  } as const

  const sections: Section[] = ["issues", "changes", "reviews", "checks"]

  return sections.flatMap((key) => {
    const path = service.paths[key]

    return path ? [{ label: labels[key], path }] : []
  })
}
