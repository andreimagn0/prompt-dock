"use client"

import { useEffect, useMemo, useState, type FormEvent } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import axios from "axios"
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  SearchIcon,
  XIcon,
} from "lucide-react"
import { getErrorMessage } from "@/api/api"
import { getCategories, type Category } from "@/api/categories"
import { getSkills, type SkillList } from "@/api/skills"
import { getTags, type TagCount } from "@/api/tags"
import { EmptyState } from "@/components/common/EmptyState"
import { ErrorState } from "@/components/common/ErrorState"
import { LoadingState } from "@/components/common/LoadingState"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Pagination,
  PaginationContent,
  PaginationItem,
} from "@/components/ui/pagination"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  SORT_OPTIONS,
  discoveryQueryString,
  isSkillSort,
  parseDiscoveryQuery,
  type DiscoveryQuery,
} from "@/lib/discoveryQuery"
import { SkillGrid } from "./SkillGrid"
import { TagFilter } from "./TagFilter"
import { categoryColor } from "@/lib/categoryColor"
import { cn } from "@/lib/utils"

const chipClass =
  "h-9 rounded-full px-4 text-sm font-bold transition-[box-shadow,transform] duration-150 outline-none hover:-translate-y-px focus-visible:ring-3 focus-visible:ring-ring motion-reduce:hover:translate-y-0"

const PAGE_SIZE = 10
const POPULAR_TAG_COUNT = 12
const ALL_CATEGORIES = "all"

// The response to one request, labelled with the request it answers.
// Results stay in state while the next request loads.
type Loaded = {
  key: string
  result: SkillList | null
  error: string
}

export function SkillDiscovery() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  // The URL is the source of truth for search, filters, sort, and page, so
  // reloading, sharing a link, and the back button all keep them.
  const query = useMemo(
    () => parseDiscoveryQuery(new URLSearchParams(searchParams.toString())),
    [searchParams]
  )

  // Bumped by "Try again" (or re-submitting the same search) so the same
  // query is fetched once more
  const [attempt, setAttempt] = useState(0)
  const requestKey = `${discoveryQueryString(query)}#${attempt}`
  const [loaded, setLoaded] = useState<Loaded>({
    key: "",
    result: null,
    error: "",
  })
  const loading = loaded.key !== requestKey
  const result = loaded.result
  const error = loading ? "" : loaded.error

  // The search box follows the URL (e.g. after Back) but can be edited
  // freely until the search is submitted.
  const [searchInput, setSearchInput] = useState(query.search)
  const [shownSearch, setShownSearch] = useState(query.search)
  if (shownSearch !== query.search) {
    setShownSearch(query.search)
    setSearchInput(query.search)
  }

  const [categories, setCategories] = useState<Category[]>([])
  const [categoriesError, setCategoriesError] = useState("")
  const [categoriesAttempt, setCategoriesAttempt] = useState(0)

  const [popularTags, setPopularTags] = useState<TagCount[]>([])

  useEffect(() => {
    const controller = new AbortController()
    const key = `${discoveryQueryString(query)}#${attempt}`

    getSkills(
      {
        search: query.search,
        category_id: query.categoryId,
        tags: query.tags,
        sort: query.sort,
        page: query.page,
        limit: PAGE_SIZE,
      },
      { signal: controller.signal }
    )
      .then((data) => setLoaded({ key, result: data, error: "" }))
      .catch((err: unknown) => {
        // A newer request replaced this one; let that request update the UI
        if (axios.isCancel(err)) return
        setLoaded((prev) => ({
          key,
          result: prev.result,
          error: getErrorMessage(err),
        }))
      })

    return () => controller.abort()
  }, [query, attempt])

  useEffect(() => {
    const controller = new AbortController()

    getCategories({ signal: controller.signal })
      .then((data) => {
        setCategories(data)
        setCategoriesError("")
      })
      .catch((err: unknown) => {
        if (axios.isCancel(err)) return
        setCategoriesError(getErrorMessage(err))
      })

    return () => controller.abort()
  }, [categoriesAttempt])

  useEffect(() => {
    const controller = new AbortController()

    // Popular tags are only shortcuts. Tag links and searching by tag name
    // still work without them, so a failure just leaves them out.
    getTags({ limit: POPULAR_TAG_COUNT }, { signal: controller.signal })
      .then(setPopularTags)
      .catch(() => {})

    return () => controller.abort()
  }, [])

  // Every change goes through the URL; the fetch effect reacts to it
  function navigate(changes: Partial<DiscoveryQuery>) {
    const next = { ...query, ...changes }
    router.push(`${pathname}${discoveryQueryString(next)}`, { scroll: false })
  }

  const totalPages = result
    ? Math.max(1, Math.ceil(result.total / result.limit))
    : 1
  const canGoBack = query.page > 1
  const canGoForward = query.page < totalPages

  const categoryItems = useMemo(
    () => [
      { value: ALL_CATEGORIES, label: "All categories" },
      ...categories.map((c) => ({ value: String(c.id), label: c.name })),
    ],
    [categories]
  )

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const search = searchInput.trim()
    if (search === query.search && query.page === 1) {
      // The URL wouldn't change, so fetch the same results again
      setAttempt((n) => n + 1)
      return
    }
    navigate({ search, page: 1 })
  }

  function handleClearSearch() {
    setSearchInput("")
    if (query.search) navigate({ search: "", page: 1 })
  }

  function handleCategoryChange(value: string | null) {
    const categoryId =
      value === null || value === ALL_CATEGORIES ? undefined : Number(value)
    navigate({ categoryId, page: 1 })
  }

  function handleSortChange(value: string | null) {
    if (!isSkillSort(value)) return
    navigate({ sort: value, page: 1 })
  }

  function handleTagToggle(tag: string) {
    const tags = query.tags.includes(tag)
      ? query.tags.filter((t) => t !== tag)
      : [...query.tags, tag]
    navigate({ tags, page: 1 })
  }

  // Sort is kept: it orders results rather than filtering them
  function handleClearFilters() {
    setSearchInput("")
    navigate({ search: "", categoryId: undefined, tags: [], page: 1 })
  }

  function goToPage(page: number) {
    const target = Math.min(Math.max(page, 1), totalPages)
    if (target !== query.page) navigate({ page: target })
  }

  const skills = result?.data ?? []
  const hasFilters = Boolean(
    query.search || query.categoryId !== undefined || query.tags.length > 0
  )
  // e.g. an old link to page 5 after skills were removed
  const pastLastPage = Boolean(result && result.total > 0 && query.page > 1)

  return (
    <section className="space-y-6" aria-labelledby="discover-heading">
      <div className="space-y-2">
        <h1 id="discover-heading" className="text-4xl font-bold tracking-tight md:text-5xl">
          Discover Skills
        </h1>
        <p className="text-lg text-muted-foreground">
          Ready-made AI prompts, shared and remixed by people like you.
        </p>
      </div>

      <div className="flex flex-col gap-4 md:flex-row md:items-end">
        <form
          role="search"
          onSubmit={handleSearch}
          className="flex flex-1 flex-col gap-2"
        >
          <Label htmlFor="skill-search" className="sr-only">Search skills</Label>
          <div className="flex gap-2">
            <Input
              id="skill-search"
              type="search"
              placeholder="Search by title, description, category, or tag"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
            />
            <Button type="submit" disabled={loading}>
              <SearchIcon aria-hidden="true" />
              Search
            </Button>
            {(searchInput || query.search) && (
              <Button
                type="button"
                variant="outline"
                onClick={handleClearSearch}
              >
                <XIcon aria-hidden="true" />
                Clear
              </Button>
            )}
          </div>
        </form>

        <div className="flex flex-col gap-2 md:hidden">
          <Label htmlFor="skill-category">Category</Label>
          <Select
            items={categoryItems}
            value={
              query.categoryId === undefined
                ? ALL_CATEGORIES
                : String(query.categoryId)
            }
            onValueChange={handleCategoryChange}
          >
            <SelectTrigger id="skill-category" className="w-full md:w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {categoryItems.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center gap-2">
          <Label htmlFor="skill-sort" className="shrink-0 text-muted-foreground">Sort by</Label>
          <Select
            items={SORT_OPTIONS}
            value={query.sort}
            onValueChange={handleSortChange}
          >
            <SelectTrigger id="skill-sort" className="w-full md:w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SORT_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {categories.length > 0 && (
        <div
          role="group"
          aria-label="Filter by category"
          className="hidden flex-wrap gap-2 md:flex"
        >
          <button
            type="button"
            aria-pressed={query.categoryId === undefined}
            onClick={() => handleCategoryChange(ALL_CATEGORIES)}
            className={cn(
              chipClass,
              query.categoryId === undefined
                ? "bg-primary text-primary-foreground"
                : "bg-card text-foreground ring-1 ring-border"
            )}
          >
            All
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={query.categoryId === c.id}
              onClick={() => handleCategoryChange(String(c.id))}
              className={cn(
                chipClass,
                categoryColor(c.id, c.name).bg,
                query.categoryId === c.id && "ring-2 ring-foreground"
              )}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <TagFilter
          selected={query.tags}
          popular={popularTags}
          onToggle={handleTagToggle}
        />
        {hasFilters && (
          <Button
            type="button"
            variant="ghost"
            className="self-start sm:self-auto"
            onClick={handleClearFilters}
          >
            <XIcon aria-hidden="true" />
            Clear all filters
          </Button>
        )}
      </div>

      {categoriesError && (
        <ErrorState
          message="Categories couldn't be loaded, so category filtering is unavailable. Skills are still listed below."
          onRetry={() => setCategoriesAttempt((n) => n + 1)}
        />
      )}

      <div aria-live="polite" aria-busy={loading}>
        {loading && <LoadingState />}

        {!loading && error && (
          <ErrorState
            message={error}
            onRetry={() => setAttempt((n) => n + 1)}
          />
        )}

        {!loading && !error && skills.length === 0 && (
          <EmptyState
            message={
              pastLastPage
                ? "There are no results on this page. Try an earlier page."
                : hasFilters
                  ? "No skills match your search or filters."
                  : "No public skills are available yet."
            }
          />
        )}

        {!loading && !error && skills.length > 0 && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {result?.total} {result?.total === 1 ? "skill" : "skills"} found
            </p>
            <SkillGrid skills={skills} categories={categories} />
          </div>
        )}
      </div>

      {!error && result && result.total > 0 && (
        <Pagination>
          <PaginationContent className="gap-3">
            <PaginationItem>
              <Button
                variant="outline"
                onClick={() => goToPage(query.page - 1)}
                disabled={loading || !canGoBack}
              >
                <ChevronLeftIcon aria-hidden="true" />
                Previous
              </Button>
            </PaginationItem>
            <PaginationItem className="text-sm text-muted-foreground">
              Page {query.page} of {totalPages}
            </PaginationItem>
            <PaginationItem>
              <Button
                variant="outline"
                onClick={() => goToPage(query.page + 1)}
                disabled={loading || !canGoForward}
              >
                Next
                <ChevronRightIcon aria-hidden="true" />
              </Button>
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      )}
    </section>
  )
}
