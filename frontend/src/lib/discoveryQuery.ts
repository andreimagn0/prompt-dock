import type { SkillSort } from "@/api/skills"
import { MAX_TAGS, isValidTag, normalizeTag } from "./tags"

// The discovery page; the home page is the welcome hub
export const DISCOVER_PATH = "/discover"

// What the discovery page shows, kept in the URL so it survives a reload and
// can be shared: /discover?search=email&category_id=2&tag=ai&tag=tone&sort=rating&page=2
export type DiscoveryQuery = {
  search: string
  categoryId: number | undefined
  tags: string[]
  sort: SkillSort
  page: number
}

export const DEFAULT_SORT: SkillSort = "newest"

export const SORT_OPTIONS: { value: SkillSort; label: string }[] = [
  { value: "newest", label: "Newest" },
  { value: "updated", label: "Recently updated" },
  { value: "rating", label: "Highest rated" },
  { value: "popular", label: "Most popular" },
  { value: "oldest", label: "Oldest" },
  { value: "title", label: "Title" },
]

export function isSkillSort(value: string | null): value is SkillSort {
  return SORT_OPTIONS.some((option) => option.value === value)
}

function positiveInt(value: string | null): number | undefined {
  if (value === null || !/^\d+$/.test(value)) return undefined
  const number = Number(value)
  return number >= 1 && Number.isSafeInteger(number) ? number : undefined
}

// Read the query from the URL. Values the API would reject (a bad page, an
// unknown sort, a malformed tag) fall back to the default instead of turning
// a hand-edited or old link into an error page.
export function parseDiscoveryQuery(params: URLSearchParams): DiscoveryQuery {
  const sort = params.get("sort")
  const tags: string[] = []
  for (const raw of params.getAll("tag")) {
    const tag = normalizeTag(raw)
    if (isValidTag(tag) && !tags.includes(tag) && tags.length < MAX_TAGS)
      tags.push(tag)
  }

  return {
    search: params.get("search")?.trim() ?? "",
    categoryId: positiveInt(params.get("category_id")),
    tags,
    sort: isSkillSort(sort) ? sort : DEFAULT_SORT,
    page: positiveInt(params.get("page")) ?? 1,
  }
}

// The URL search string for a query, in a fixed order, leaving out defaults.
// Returns "" when nothing differs from the default view.
export function discoveryQueryString(query: DiscoveryQuery): string {
  const params = new URLSearchParams()
  if (query.search) params.set("search", query.search)
  if (query.categoryId !== undefined)
    params.set("category_id", String(query.categoryId))
  for (const tag of query.tags) params.append("tag", tag)
  if (query.sort !== DEFAULT_SORT) params.set("sort", query.sort)
  if (query.page > 1) params.set("page", String(query.page))
  const search = params.toString()
  return search ? `?${search}` : ""
}

// Link to the discovery page filtered by one tag, e.g. from a skill's tags
export function tagHref(tag: string): string {
  return `${DISCOVER_PATH}${discoveryQueryString({
    search: "",
    categoryId: undefined,
    tags: [tag],
    sort: DEFAULT_SORT,
    page: 1,
  })}`
}
