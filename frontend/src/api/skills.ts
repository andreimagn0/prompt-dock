import api from "./api"

export type Skill = {
  id: number
  title: string
  description: string
  content: string
  current_version: number
  parent_skill_id: number | null
  user_id: number
  author: { id: number; username: string }
  category_id: number
  is_public: boolean
  // tag names, alphabetical
  tags: string[]
  average_rating: number | null
  created_at: string
  updated_at: string
}

export type SkillList = {
  data: Skill[]
  page: number
  limit: number
  total: number
}

// "rating" is highest rated, "updated" is recently updated, and "popular"
// counts saves, ratings, and forks. "trending" is in the API spec but the
// backend rejects it for now.
export type SkillSort =
  "newest" | "updated" | "rating" | "popular" | "oldest" | "title"

export type SkillQueryParams = {
  search?: string
  category_id?: number
  // a skill must have every tag listed
  tags?: string[]
  sort?: SkillSort
  page?: number
  limit?: number
}

// Drop empty values so only filters that are actually set reach the API.
// Tags go out as a repeated "tag" parameter: ?tag=ai&tag=email
export function buildSkillParams(params: SkillQueryParams): URLSearchParams {
  const query = new URLSearchParams()
  const search = params.search?.trim()

  if (search) query.set("search", search)
  if (params.category_id !== undefined)
    query.set("category_id", String(params.category_id))
  for (const tag of params.tags ?? []) query.append("tag", tag)
  if (params.sort) query.set("sort", params.sort)
  if (params.page !== undefined) query.set("page", String(params.page))
  if (params.limit !== undefined) query.set("limit", String(params.limit))

  return query
}

export const getSkills = (
  params: SkillQueryParams = {},
  options: { signal?: AbortSignal } = {}
) =>
  api
    .get<SkillList>("/skills", {
      params: buildSkillParams(params),
      signal: options.signal,
    })
    .then((r) => r.data)

// GET /skills/{id}. The shared client adds the JWT when one is saved, so owners
// can load their private skills; everyone else gets a 404 for those.
export const getSkill = (
  skillId: number,
  options: { signal?: AbortSignal } = {}
) =>
  api
    .get<Skill>(`/skills/${skillId}`, { signal: options.signal })
    .then((r) => r.data)

// Fields the client may set on POST /skills. Owner, version and fork parent
// are assigned by the server.
export type SkillInput = {
  title: string
  description: string
  content: string
  category_id: number
  is_public: boolean
  // normalized names; on PUT, sending tags replaces them all
  tags: string[]
}

// POST /skills (requires login). Returns the created skill.
export const createSkill = (data: SkillInput) =>
  api.post<Skill>("/skills", data).then((r) => r.data)

// PUT /skills/{id} (owner only). Only the fields sent are changed.
export const updateSkill = (skillId: number, data: Partial<SkillInput>) =>
  api.put<Skill>(`/skills/${skillId}`, data).then((r) => r.data)

// DELETE /skills/{id} (owner only)
export const deleteSkill = (skillId: number) =>
  api.delete<{ message: string }>(`/skills/${skillId}`).then((r) => r.data)
