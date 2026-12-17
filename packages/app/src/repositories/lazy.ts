import { lazy } from "solid-js"

export const Repositories = lazy(async () => {
  const { Repositories } = await import("./view")

  return { default: Repositories }
})

export const Integrations = lazy(async () => {
  const { Integrations } = await import("./view")

  return { default: Integrations }
})

export const RepositoryMenu = lazy(async () => {
  const { RepositoryMenu } = await import("./view")

  return { default: RepositoryMenu }
})
