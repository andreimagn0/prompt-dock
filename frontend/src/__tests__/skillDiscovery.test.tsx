import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { getCategories } from "@/api/categories"
import { getSkills, type Skill, type SkillList } from "@/api/skills"
import { getTags } from "@/api/tags"
import { SkillDiscovery } from "@/components/skills/SkillDiscovery"
import { apiError } from "./helpers"

// The page reads its query from the URL. Tests set the URL, and push()
// records where the page navigates; followPush() then "arrives" there.
let mockSearch = ""
const mockPush = jest.fn()

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
  usePathname: () => "/discover",
  useSearchParams: () => mockSearchParams(),
}))

// Same object until the URL changes, like Next.js
let cachedParams: { search: string; params: URLSearchParams } | null = null
function mockSearchParams() {
  if (cachedParams?.search !== mockSearch)
    cachedParams = {
      search: mockSearch,
      params: new URLSearchParams(mockSearch),
    }
  return cachedParams.params
}

jest.mock("@/api/skills", () => ({ getSkills: jest.fn() }))
jest.mock("@/api/categories", () => ({ getCategories: jest.fn() }))
jest.mock("@/api/tags", () => ({ getTags: jest.fn() }))

const categories = [
  { id: 1, name: "Writing", description: null },
  { id: 2, name: "Finance", description: null },
]

function makeSkill(id: number, overrides: Partial<Skill> = {}): Skill {
  return {
    id,
    title: `Skill ${id}`,
    description: "Does a thing",
    content: "Prompt",
    current_version: 1,
    parent_skill_id: null,
    user_id: 1,
    author: { id: 1, username: "alice" },
    category_id: 1,
    is_public: true,
    tags: [],
    average_rating: null,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  }
}

function page(
  skills: Skill[],
  total = skills.length,
  pageNumber = 1
): SkillList {
  return { data: skills, page: pageNumber, limit: 10, total }
}

function renderAt(search: string) {
  mockSearch = search
  return render(<SkillDiscovery />)
}

// The URL the last push() went to
function pushedUrl(): string {
  const calls = mockPush.mock.calls
  return calls[calls.length - 1][0]
}

async function followPush(rerender: (ui: React.ReactElement) => void) {
  mockSearch = pushedUrl().replace(/^[^?]*/, "")
  await act(async () => rerender(<SkillDiscovery />))
}

// Pick an option the way a mouse does. The Select ignores a bare click on an
// option that isn't highlighted, since the press must start on the option.
async function choose(label: string, option: string) {
  fireEvent.click(screen.getByLabelText(label))
  const item = await screen.findByRole("option", { name: option })
  fireEvent.pointerDown(item)
  fireEvent.click(item)
}

function lastSkillsQuery() {
  const calls = jest.mocked(getSkills).mock.calls
  return calls[calls.length - 1][0]
}

beforeEach(() => {
  jest.clearAllMocks()
  mockSearch = ""
  cachedParams = null
  jest.mocked(getSkills).mockResolvedValue(page([makeSkill(1)]))
  jest.mocked(getCategories).mockResolvedValue(categories)
  jest.mocked(getTags).mockResolvedValue([
    { name: "email", skill_count: 4 },
    { name: "ai", skill_count: 2 },
  ])
})

describe("Skill discovery URL state", () => {
  it("loads the search, filters, sort, and page from the URL", async () => {
    renderAt("?search=email&category_id=2&tag=ai&tag=tone&sort=rating&page=2")

    await screen.findByRole("link", { name: "Skill 1" })
    expect(getSkills).toHaveBeenCalledWith(
      {
        search: "email",
        category_id: 2,
        tags: ["ai", "tone"],
        sort: "rating",
        page: 2,
        limit: 10,
      },
      expect.anything()
    )
    expect(
      (screen.getByLabelText("Search skills") as HTMLInputElement).value
    ).toBe("email")
    expect(screen.getByLabelText("Category").textContent).toContain("Finance")
    expect(screen.getByLabelText("Sort by").textContent).toContain(
      "Highest rated"
    )
    // tags from the URL show as selected, even ones that aren't popular
    expect(
      screen.getByRole("button", { name: /^ai/ }).getAttribute("aria-pressed")
    ).toBe("true")
    expect(
      screen.getByRole("button", { name: "tone" }).getAttribute("aria-pressed")
    ).toBe("true")
    expect(
      screen
        .getByRole("button", { name: /^email/ })
        .getAttribute("aria-pressed")
    ).toBe("false")
  })

  it("ignores URL values the API would reject", async () => {
    renderAt("?sort=bogus&page=-1&category_id=abc&tag=c%2B%2B")

    await screen.findByRole("link", { name: "Skill 1" })
    expect(lastSkillsQuery()).toEqual({
      search: "",
      category_id: undefined,
      tags: [],
      sort: "newest",
      page: 1,
      limit: 10,
    })
  })

  it("puts a search in the URL and goes back to page 1", async () => {
    const { rerender } = renderAt("?page=3&sort=title")
    await screen.findByRole("link", { name: "Skill 1" })

    fireEvent.change(screen.getByLabelText("Search skills"), {
      target: { value: "  budget  " },
    })
    fireEvent.click(screen.getByRole("button", { name: "Search" }))

    expect(pushedUrl()).toBe("/discover?search=budget&sort=title")
    await followPush(rerender)
    expect(lastSkillsQuery()).toMatchObject({
      search: "budget",
      sort: "title",
      page: 1,
    })
  })

  it("searches again when the same search is submitted", async () => {
    renderAt("?search=budget")
    await screen.findByRole("link", { name: "Skill 1" })

    fireEvent.click(screen.getByRole("button", { name: "Search" }))

    await waitFor(() => expect(getSkills).toHaveBeenCalledTimes(2))
    expect(mockPush).not.toHaveBeenCalled()
  })

  it("adds and removes tag filters through the URL", async () => {
    const { rerender } = renderAt("?category_id=1")
    await screen.findByRole("link", { name: "Skill 1" })

    fireEvent.click(screen.getByRole("button", { name: /^email/ }))
    expect(pushedUrl()).toBe("/discover?category_id=1&tag=email")
    await followPush(rerender)

    fireEvent.click(screen.getByRole("button", { name: /^ai/ }))
    expect(pushedUrl()).toBe("/discover?category_id=1&tag=email&tag=ai")
    await followPush(rerender)
    expect(lastSkillsQuery()).toMatchObject({
      category_id: 1,
      tags: ["email", "ai"],
    })

    fireEvent.click(screen.getByRole("button", { name: /^email/ }))
    expect(pushedUrl()).toBe("/discover?category_id=1&tag=ai")
  })

  it("puts the category and sort in the URL", async () => {
    renderAt("?page=2")
    await screen.findByRole("link", { name: "Skill 1" })

    await choose("Category", "Finance")
    expect(pushedUrl()).toBe("/discover?category_id=2")

    await choose("Sort by", "Most popular")
    expect(pushedUrl()).toBe("/discover?sort=popular")
  })

  it("keeps the filters when changing page", async () => {
    jest.mocked(getSkills).mockResolvedValue(page([makeSkill(1)], 25))
    const { rerender } = renderAt("?tag=ai&sort=updated")

    await screen.findByText("Page 1 of 3")
    fireEvent.click(screen.getByRole("button", { name: "Next" }))
    expect(pushedUrl()).toBe("/discover?tag=ai&sort=updated&page=2")

    await followPush(rerender)
    expect(await screen.findByText("Page 2 of 3")).toBeTruthy()
    expect(lastSkillsQuery()).toMatchObject({ tags: ["ai"], page: 2 })
  })

  it("clears search, category, and tags but keeps the sort", async () => {
    renderAt("?search=x&category_id=1&tag=ai&sort=rating&page=2")
    await screen.findByRole("link", { name: "Skill 1" })

    fireEvent.click(screen.getByRole("button", { name: "Clear all filters" }))

    expect(pushedUrl()).toBe("/discover?sort=rating")
  })

  it("follows the URL when it changes, e.g. after Back", async () => {
    const { rerender } = renderAt("?search=first")
    await screen.findByRole("link", { name: "Skill 1" })

    mockSearch = "?search=second&tag=email"
    await act(async () => rerender(<SkillDiscovery />))

    expect(
      (screen.getByLabelText("Search skills") as HTMLInputElement).value
    ).toBe("second")
    expect(lastSkillsQuery()).toMatchObject({
      search: "second",
      tags: ["email"],
    })
  })
})

describe("Skill discovery results", () => {
  it("shows each skill's tags on its card", async () => {
    jest
      .mocked(getSkills)
      .mockResolvedValue(page([makeSkill(1, { tags: ["ai", "email"] })]))
    renderAt("")

    const tags = await screen.findByRole("list", { name: "Tags" })
    expect(tags.textContent).toBe("aiemail")
  })

  it("says when nothing matches the filters", async () => {
    jest.mocked(getSkills).mockResolvedValue(page([]))
    renderAt("?tag=nothing-here")

    expect(
      await screen.findByText("No skills match your search or filters.")
    ).toBeTruthy()
  })

  it("explains a page past the end of the results", async () => {
    jest.mocked(getSkills).mockResolvedValue(page([], 3, 5))
    renderAt("?page=5")

    expect(
      await screen.findByText(
        "There are no results on this page. Try an earlier page."
      )
    ).toBeTruthy()
    expect(
      (screen.getByRole("button", { name: "Previous" }) as HTMLButtonElement)
        .disabled
    ).toBe(false)
  })

  it("shows the API's validation message and retries the same query", async () => {
    jest
      .mocked(getSkills)
      .mockRejectedValueOnce(apiError("Sort not supported yet"))
    renderAt("?tag=ai")

    expect(await screen.findByText("Sort not supported yet")).toBeTruthy()

    fireEvent.click(screen.getByRole("button", { name: "Try again" }))

    expect(await screen.findByRole("link", { name: "Skill 1" })).toBeTruthy()
    expect(getSkills).toHaveBeenCalledTimes(2)
    expect(lastSkillsQuery()).toMatchObject({ tags: ["ai"] })
  })

  it("still lists skills when popular tags fail to load", async () => {
    jest.mocked(getTags).mockRejectedValue(apiError("Down", 500))
    renderAt("")

    expect(await screen.findByRole("link", { name: "Skill 1" })).toBeTruthy()
    expect(screen.queryByRole("group", { name: "Tags" })).toBeNull()
  })

  it("stops offering more tags once ten are selected", async () => {
    const ten = Array.from({ length: 10 }, (_, n) => `tag=t${n}`).join("&")
    renderAt(`?${ten}`)
    await screen.findByRole("link", { name: "Skill 1" })

    expect(
      (screen.getByRole("button", { name: /^email/ }) as HTMLButtonElement)
        .disabled
    ).toBe(true)
    // selected tags can still be removed
    expect(
      (screen.getByRole("button", { name: "t0" }) as HTMLButtonElement).disabled
    ).toBe(false)
  })
})
