import api from "./api"

export type TagCount = {
  name: string
  // public skills that use the tag
  skill_count: number
}

// GET /tags: tags on public skills, most used first
export const getTags = (
  params: { limit?: number } = {},
  options: { signal?: AbortSignal } = {}
) =>
  api
    .get<TagCount[]>("/tags", { params, signal: options.signal })
    .then((r) => r.data)
