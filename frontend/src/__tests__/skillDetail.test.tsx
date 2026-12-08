import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { AxiosError, AxiosHeaders, type AxiosResponse } from "axios"
import { AuthProvider } from "@/context/AuthContext"
import { getMe } from "@/api/auth"
import { deleteSkill, getSkill, type Skill } from "@/api/skills"
import { createFork, createVersion, getForks, getMyRating, getVersions, rateSkill } from "@/api/community"
import { getUser } from "@/api/users"
import { getCategories } from "@/api/categories"
import { SkillDetail } from "@/components/skills/SkillDetail"
import { getRecentlyViewed } from "@/lib/recentlyViewed"
import { categoryColor } from "@/lib/categoryColor"

const mockPush = jest.fn()
const mockReplace = jest.fn()

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
  usePathname: () => "/",
}))

jest.mock("@/api/auth", () => ({ login: jest.fn(), getMe: jest.fn() }))
jest.mock("@/api/skills", () => ({
  getSkill: jest.fn(),
  deleteSkill: jest.fn(),
}))
jest.mock("@/api/users", () => ({ getUser: jest.fn() }))
jest.mock("@/api/categories", () => ({ getCategories: jest.fn() }))

jest.mock("@/api/collections", () => ({
  getCollections: jest.fn().mockResolvedValue([]),
}))

jest.mock("@/api/community", () => ({
  getSavedSkills: jest.fn().mockResolvedValue([]),
  saveSkill: jest.fn(),
  unsaveSkill: jest.fn(),
  rateSkill: jest.fn(),
  getMyRating: jest.fn().mockResolvedValue(null),
  getVersions: jest.fn().mockResolvedValue([]),
  getForks: jest.fn().mockResolvedValue([]),
  createVersion: jest.fn(),
  createFork: jest.fn(),
  getComments: jest.fn().mockResolvedValue([]),
  createComment: jest.fn(),
  updateComment: jest.fn(),
  deleteComment: jest.fn(),
}))

const skill: Skill = {
  id: 7,
  title: "Budget my month",
  description: "Builds a monthly budget",
  content: "You are a budgeting assistant.",
  current_version: 3,
  parent_skill_id: null,
  user_id: 1,
  author: { id: 1, username: "alice" },
  category_id: 2,
  is_public: true,
  tags: [],
  average_rating: null,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-02-01T00:00:00Z",
}

const loggedInUser = {
  id: 1,
  username: "alice",
  email: "alice@example.com",
  created_at: "2026-01-01",
}

// someone who doesn't own the skill, so they can rate it
const otherUser = {
  id: 2,
  username: "bob",
  email: "bob@example.com",
  created_at: "2026-01-01",
}

function httpError(status: number) {
  const config = { headers: new AxiosHeaders() }
  const response = {
    status,
    statusText: "",
    data: { detail: "x" },
    headers: {},
    config,
  } as AxiosResponse

  return new AxiosError(
    "Request failed",
    "ERR_BAD_REQUEST",
    config,
    null,
    response
  )
}

function renderDetail() {
  return render(
    <AuthProvider>
      <SkillDetail skillId={7} />
    </AuthProvider>
  )
}

beforeEach(() => {
  jest.clearAllMocks()

  // Logged out unless a test says otherwise
  jest.mocked(getMe).mockRejectedValue(new Error("Not logged in"))

  jest.mocked(getSkill).mockResolvedValue(skill)
  jest.mocked(getVersions).mockResolvedValue([])

  jest.mocked(getUser).mockResolvedValue({
    id: 1,
    username: "alice",
    created_at: "2026-01-01",
  })

  jest.mocked(getCategories).mockResolvedValue([
    { id: 1, name: "Writing", description: null },
    { id: 2, name: "Finance", description: null },
  ])
})

describe("SkillDetail", () => {
  it("shows the skill's information", async () => {
    renderDetail()

    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Budget my month",
      })
    ).toBeTruthy()

    expect(screen.getAllByText("Builds a monthly budget")).toHaveLength(2)
    expect(screen.getByText("You are a budgeting assistant.")).toBeTruthy()
    expect(screen.getByText("3")).toBeTruthy()
    expect(screen.getByText("Created")).toBeTruthy()
    expect(screen.getByText("Last updated")).toBeTruthy()
    expect(screen.queryByText("Private")).toBeNull()
    expect(getSkill).toHaveBeenCalledWith(7, expect.anything())
  })

  it("goes back to all skills by default", async () => {
    renderDetail()

    const back = await screen.findByRole("link", { name: "All skills" })
    expect(back.getAttribute("href")).toBe("/discover")
  })

  it("goes back to the page the skill was opened from", async () => {
    render(
      <AuthProvider>
        <SkillDetail skillId={7} from="/profile" />
      </AuthProvider>
    )

    const back = await screen.findByRole("link", { name: "Your profile" })
    expect(back.getAttribute("href")).toBe("/profile")
  })

  it("puts the header on a band in the skill's category colour", async () => {
    renderDetail()

    const heading = await screen.findByRole("heading", { level: 1, name: "Budget my month" })

    expect(heading.closest("header")?.className).toContain(categoryColor(2).surface)
  })

  it("colours the header by the category's name once it loads", async () => {
    renderDetail()

    await screen.findByRole("link", { name: "Finance" })
    const heading = screen.getByRole("heading", { level: 1, name: "Budget my month" })

    expect(heading.closest("header")?.className).toContain(categoryColor(2, "Finance").surface)
  })

  it("lists Save and fork before Rating in the side panel", async () => {
    renderDetail()

    const panel = await screen.findByRole("complementary", { name: "Community" })
    const headings = within(panel).getAllByRole("heading").map((h) => h.textContent)

    expect(headings.indexOf("Save and fork")).toBeLessThan(headings.indexOf("Rating"))
  })

  it("compares saved versions side by side", async () => {
    jest.mocked(getVersions).mockResolvedValue([
      { id: 1, skill_id: 7, version_number: 1, title: "Budget", description: "First", content: "Plan {{amount}}", created_by: 1, created_at: "2026-01-01T00:00:00Z" },
      { id: 2, skill_id: 7, version_number: 2, title: "Budget better", description: "Second", content: "Plan {{amount}} carefully", created_by: 1, created_at: "2026-02-01T00:00:00Z" },
    ])

    renderDetail()

    expect(await screen.findByRole("heading", { name: "Compare versions" })).toBeTruthy()
    expect(screen.getAllByText("Budget better", { exact: false })).toHaveLength(2)
    expect(screen.getAllByText("Plan {{amount}}", { exact: true })).toHaveLength(3)
    expect(screen.getAllByText("Plan {{amount}} carefully", { exact: true })).toHaveLength(3)
    fireEvent.change(screen.getByLabelText("amount"), { target: { value: "500" } })
    expect(screen.getByLabelText("Completed version 1").textContent).toContain("Plan 500")
    expect(screen.getByLabelText("Completed version 2").textContent).toContain("Plan 500 carefully")
  })

  it("links to the owner's public profile", async () => {
    renderDetail()

    const owner = await screen.findByRole("link", { name: "@alice" })

    expect(owner.getAttribute("href")).toBe("/users/1")
  })

  it("shows the category name and links back to the category", async () => {
    renderDetail()

    const category = await screen.findByRole("link", {
      name: "Finance",
    })

    expect(category.getAttribute("href")).toBe("/categories/2")
  })

  it("links each tag to skills with that tag", async () => {
    jest
      .mocked(getSkill)
      .mockResolvedValue({ ...skill, tags: ["budgeting", "code-review"] })

    renderDetail()

    const tags = within(await screen.findByRole("list", { name: "Tags" }))
    expect(
      tags
        .getByRole("link", { name: "Skills tagged budgeting" })
        .getAttribute("href")
    ).toBe("/discover?tag=budgeting")
    expect(
      tags
        .getByRole("link", { name: "Skills tagged code-review" })
        .getAttribute("href")
    ).toBe("/discover?tag=code-review")
  })

  it("shows no tag list for an untagged skill", async () => {
    renderDetail()

    await screen.findByRole("heading", { name: "Budget my month" })
    expect(screen.queryByRole("list", { name: "Tags" })).toBeNull()
  })

  it("falls back to the ID when the category can't be loaded", async () => {
    jest.mocked(getCategories).mockRejectedValue(httpError(500))

    renderDetail()

    const category = await screen.findByRole("link", { name: "Category #2" })

    expect(category.getAttribute("href")).toBe("/categories/2")
  })

  it("shows the private badge and average rating when present", async () => {
    jest.mocked(getSkill).mockResolvedValue({
      ...skill,
      is_public: false,
      average_rating: 4.25,
    })

    renderDetail()

    expect(await screen.findByText("Private")).toBeTruthy()

    expect(
      await screen.findByText(/Average rating: 4\.3 out of 5/)
    ).toBeTruthy()
  })

  it("shows the community features", async () => {
    renderDetail()

    const community = await screen.findByRole("complementary", {
      name: "Community",
    })

    for (const name of ["Rating", "Save and fork", "Forks"]) {
      expect(
        within(community).getByRole("heading", { level: 2, name })
      ).toBeTruthy()
    }
    for (const name of ["Skill content", "Comments"]) {
      expect(screen.getByRole("heading", { level: 2, name })).toBeTruthy()
    }
  })

  it("lists the skill's forks with their authors", async () => {
    jest.mocked(getForks).mockResolvedValueOnce([
      {
        id: 12,
        title: "Budget my month (Fork)",
        description: "Tweaked",
        content: "x",
        current_version: 2,
        is_public: true,
        average_rating: null,
        created_at: "2026-03-01T00:00:00Z",
        author: { id: 2, username: "bob" },
      },
    ])

    renderDetail()

    const fork = await screen.findByRole("link", { name: "Budget my month (Fork)" })
    expect(fork.getAttribute("href")).toBe("/skills/12")
    expect(screen.getByText(/by @bob/)).toBeTruthy()
    expect(
      screen.getByRole("link", { name: "Compare all 1 →" }).getAttribute("href")
    ).toBe("/skills/7/forks")
  })

  it("links a fork back to its original", async () => {
    jest.mocked(getSkill)
      .mockResolvedValueOnce({ ...skill, id: 12, title: "My copy", parent_skill_id: 7 })
      .mockResolvedValueOnce(skill)

    renderDetail()

    const original = await screen.findByRole("link", { name: "Budget my month" })
    expect(original.getAttribute("href")).toBe("/skills/7")
    expect(screen.getByText(/Forked from/)).toBeTruthy()
  })

  it("doesn't link to an original that can't be loaded", async () => {
    jest.mocked(getSkill)
      .mockResolvedValueOnce({ ...skill, id: 12, title: "My copy", parent_skill_id: 7 })
      .mockRejectedValueOnce(httpError(404))

    renderDetail()

    await waitFor(() =>
      expect(screen.getByText("the original skill").closest("a")).toBeNull()
    )
  })

  it("goes to the original's forks after deleting your fork", async () => {
    jest.mocked(getMe).mockResolvedValue(loggedInUser)
    jest.mocked(getSkill).mockResolvedValue({ ...skill, id: 12, parent_skill_id: 7 })
    jest.mocked(deleteSkill).mockResolvedValue({ message: "Skill deleted" })

    renderDetail()

    fireEvent.click(await screen.findByRole("button", { name: "Delete skill" }))
    fireEvent.click(await screen.findByRole("button", { name: "Delete" }))

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/skills/7/forks"))
  })

  it("shows the owner how to save a snapshot when there are none", async () => {
    jest.mocked(getMe).mockResolvedValue(loggedInUser)
    renderDetail()

    expect(await screen.findByText("No snapshots saved yet.")).toBeTruthy()
    expect(screen.getByText(/this skill is on version 3/)).toBeTruthy()
  })

  it("hides saved versions from visitors when there are none", async () => {
    renderDetail()
    await screen.findByRole("heading", { level: 2, name: "Comments" })
    await waitFor(() => expect(getVersions).toHaveBeenCalled())

    expect(screen.queryByRole("heading", { name: "Saved versions" })).toBeNull()
    expect(screen.queryByText("No snapshots saved yet.")).toBeNull()
  })

  it("stops the owner from saving the same snapshot twice", async () => {
    jest.mocked(getMe).mockResolvedValue(loggedInUser)
    jest.mocked(createVersion).mockResolvedValueOnce({
      id: 9,
      skill_id: 7,
      version_number: 3,
      title: skill.title,
      description: skill.description,
      content: skill.content,
      created_by: 1,
      created_at: "2026-03-01T00:00:00Z",
    })

    renderDetail()
    await screen.findByText("No snapshots saved yet.")

    fireEvent.click(
      await screen.findByRole("button", { name: "Save snapshot of version 3" })
    )

    const saved = await screen.findByRole<HTMLButtonElement>("button", {
      name: "Version 3 saved",
    })
    expect(saved.disabled).toBe(true)
    expect(createVersion).toHaveBeenCalledTimes(1)
  })

  it("shows the current snapshot as already saved", async () => {
    jest.mocked(getMe).mockResolvedValue(loggedInUser)
    jest.mocked(getVersions).mockResolvedValueOnce([
      {
        id: 9,
        skill_id: 7,
        version_number: 3,
        title: skill.title,
        description: null,
        content: null,
        created_by: 1,
        created_at: "2026-03-01T00:00:00Z",
      },
    ])

    renderDetail()

    const saved = await screen.findByRole<HTMLButtonElement>("button", {
      name: "Version 3 saved",
    })
    expect(saved.disabled).toBe(true)
  })

it("allows a logged-in user to submit a rating", async () => {
  jest.mocked(getMe).mockResolvedValue(otherUser)

  jest.mocked(getSkill)
    .mockResolvedValueOnce(skill)
    .mockResolvedValueOnce({ ...skill, average_rating: 4 })

  renderDetail()

  await screen.findByRole("heading", {
    level: 1,
    name: "Budget my month",
  })

  fireEvent.click(screen.getByRole("button", { name: "4 stars" }))
  fireEvent.click(screen.getByRole("button", { name: /submit rating/i }))

  expect(rateSkill).toHaveBeenCalledWith(7, { value: 4 })
  expect(await screen.findByText("Your rating was submitted.")).toBeTruthy()
})

it("shows the logged-in user's existing rating", async () => {
  jest.mocked(getMe).mockResolvedValue(otherUser)

  jest.mocked(getMyRating).mockResolvedValueOnce({
    id: 1,
    skill_id: 7,
    user_id: 2,
    value: 4,
    created_at: "2026-03-01T00:00:00Z",
    updated_at: "2026-03-01T00:00:00Z",
  })

  renderDetail()

  expect(
    await screen.findByRole("button", {
      name: "4 stars",
      pressed: true,
    })
  ).toBeTruthy()

  expect(getMyRating).toHaveBeenCalledWith(7)
  expect(screen.getByText("You rated this 4 out of 5.")).toBeTruthy()
  expect(screen.getByRole("button", { name: "Update rating" })).toBeTruthy()
})

it("doesn't let the owner rate their own skill", async () => {
  jest.mocked(getMe).mockResolvedValue(loggedInUser)
  renderDetail()

  const community = await screen.findByRole("complementary", { name: "Community" })
  expect(await within(community).findByText("You can't rate your own skill.")).toBeTruthy()
  expect(within(community).queryByRole("button", { name: "4 stars" })).toBeNull()
  expect(getMyRating).not.toHaveBeenCalled()
})

it("forks in one request and opens the new copy", async () => {
  jest.mocked(getMe).mockResolvedValue(loggedInUser)

  jest.mocked(createFork).mockResolvedValueOnce({
    id: 5,
    original_skill_id: 7,
    forked_skill_id: 42,
    user_id: 1,
    created_at: "2026-03-01T00:00:00Z",
  })

  renderDetail()

  fireEvent.click(
    await screen.findByRole("button", {
      name: "Fork this skill",
    })
  )

  expect(
    await screen.findByText("Fork created successfully.")
  ).toBeTruthy()

  await waitFor(() => {
    expect(createFork).toHaveBeenCalledWith({
      original_skill_id: 7,
    })
  })

  expect(mockPush).toHaveBeenCalledWith("/skills/42")
})

it("offers adding the skill to a collection when logged in", async () => {
  jest.mocked(getMe).mockResolvedValue(loggedInUser)
  renderDetail()

  const community = await screen.findByRole("complementary", { name: "Community" })
  expect(await within(community).findByRole("button", { name: "Add to collection" })).toBeTruthy()
})

it("does not ask for a rating when logged out", async () => {
  renderDetail()

  const login = await screen.findByRole("link", { name: "Log in to rate this skill." })
  expect(login.getAttribute("href")).toBe("/login?next=%2Fskills%2F7")
  expect(getMyRating).not.toHaveBeenCalled()
})
  it("shows not found for a missing skill", async () => {
    jest.mocked(getSkill).mockRejectedValue(httpError(404))

    renderDetail()

    expect(
      await screen.findByRole("heading", {
        name: "Skill not found",
      })
    ).toBeTruthy()

    expect(screen.queryByRole("region", { name: "Community" })).toBeNull()
  })

  it("shows a retryable error when the skill fails to load", async () => {
    jest.mocked(getSkill).mockRejectedValueOnce(httpError(500))

    renderDetail()

    expect((await screen.findByRole("alert")).textContent).toContain(
      "This skill couldn't be loaded"
    )

    fireEvent.click(screen.getByRole("button", { name: "Try again" }))

    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Budget my month",
      })
    ).toBeTruthy()

    expect(getSkill).toHaveBeenCalledTimes(2)
  })
})

describe("SkillDetail recently viewed", () => {
  it("adds the skill to the logged-in user's history", async () => {
    jest.mocked(getMe).mockResolvedValue(loggedInUser)

    renderDetail()

    await screen.findByRole("heading", { level: 1, name: "Budget my month" })
    await waitFor(() => expect(getRecentlyViewed(1)).toEqual([7]))
  })

  it("records nothing for logged-out visitors", async () => {
    renderDetail()

    await screen.findByRole("heading", { level: 1, name: "Budget my month" })
    expect(localStorage.length).toBe(0)
  })

  it("records nothing when the skill can't be loaded", async () => {
    jest.mocked(getMe).mockResolvedValue(loggedInUser)
    jest.mocked(getSkill).mockRejectedValue(httpError(404))

    renderDetail()

    await screen.findByRole("heading", { name: "Skill not found" })
    expect(getRecentlyViewed(1)).toEqual([])
  })
})
