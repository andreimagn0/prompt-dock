import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import { AuthProvider } from "@/context/AuthContext"
import { getMe } from "@/api/auth"
import { getCategories } from "@/api/categories"
import { getTags } from "@/api/tags"
import { getSavedSkills, type SavedSkill } from "@/api/community"
import { getSkill, getSkills, type Skill } from "@/api/skills"
import { getMySkills } from "@/api/users"
import HomePage from "@/app/(main)/page"
import DiscoverPage from "@/app/(main)/discover/page"
import { getRecentlyViewed, recordSkillView } from "@/lib/recentlyViewed"
import { apiError, deferred } from "./helpers"

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}))
jest.mock("@/api/tags", () => ({ getTags: jest.fn() }))

jest.mock("@/api/auth", () => ({ login: jest.fn(), getMe: jest.fn() }))
jest.mock("@/api/skills", () => ({ getSkill: jest.fn(), getSkills: jest.fn() }))
jest.mock("@/api/users", () => ({ getMySkills: jest.fn() }))
jest.mock("@/api/community", () => ({ getSavedSkills: jest.fn() }))
jest.mock("@/api/categories", () => ({ getCategories: jest.fn() }))

const alice = {
  id: 1,
  username: "alice",
  email: "alice@example.com",
  created_at: "2026-01-01",
}

function makeSkill(id: number, overrides: Partial<Skill> = {}): Skill {
  return {
    id,
    title: `Skill ${id}`,
    description: `Description ${id}`,
    content: "...",
    current_version: 1,
    parent_skill_id: null,
    user_id: 2,
    author: { id: 2, username: "bob" },
    category_id: 1,
    is_public: true,
    average_rating: null,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    tags: [],
    ...overrides,
  }
}

function saved(skill: Skill): SavedSkill {
  return {
    id: skill.id * 10,
    user_id: 1,
    skill_id: skill.id,
    created_at: "2026-01-01",
    skill,
  }
}

function page(skills: Skill[], total = skills.length) {
  return { data: skills, page: 1, limit: 3, total }
}

function renderHome() {
  return render(
    <AuthProvider>
      <HomePage />
    </AuthProvider>
  )
}

function section(name: string) {
  return screen.getByRole("region", { name })
}

async function openHub() {
  jest.mocked(getMe).mockResolvedValue(alice)
  renderHome()
  await screen.findByRole("heading", { level: 1, name: "Welcome, alice" })
}

beforeEach(() => {
  jest.resetAllMocks()
  jest.mocked(getTags).mockResolvedValue([])
  jest.mocked(getMe).mockRejectedValue(new Error("Not logged in"))
  jest.mocked(getCategories).mockResolvedValue([
    { id: 1, name: "Writing", description: null },
    { id: 2, name: "Coding", description: null },
  ])
  jest.mocked(getSkills).mockResolvedValue(page([]))
  jest.mocked(getMySkills).mockResolvedValue(page([]))
  jest.mocked(getSavedSkills).mockResolvedValue([])
})

describe("Home page, logged out", () => {
  it("shows the public welcome with the latest skills", async () => {
    jest.mocked(getSkills).mockResolvedValue(page([makeSkill(5)]))

    renderHome()

    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Find, share, and remix AI skills",
      })
    ).toBeTruthy()
    const latest = section("Latest skills")
    expect(
      await within(latest).findByRole("link", { name: "Skill 5" })
    ).toBeTruthy()
    expect(getSkills).toHaveBeenCalledWith({ sort: "newest", limit: 6 })
    expect(getMySkills).not.toHaveBeenCalled()
    expect(getSavedSkills).not.toHaveBeenCalled()

    expect(
      screen.getByRole("link", { name: "Browse skills" }).getAttribute("href")
    ).toBe("/discover")
    expect(
      screen
        .getByRole("link", { name: "Create an account" })
        .getAttribute("href")
    ).toBe("/register")
  })

  it("explains when no skills are public yet", async () => {
    renderHome()

    expect(
      await screen.findByText("No public skills have been shared yet.")
    ).toBeTruthy()
  })

  it("recovers from a failed load", async () => {
    jest
      .mocked(getSkills)
      .mockRejectedValueOnce(apiError("Server error", 500))
      .mockResolvedValueOnce(page([makeSkill(5)]))

    renderHome()

    expect(
      await screen.findByText("The latest skills couldn't be loaded.")
    ).toBeTruthy()

    fireEvent.click(screen.getByRole("button", { name: "Try again" }))

    expect(await screen.findByRole("link", { name: "Skill 5" })).toBeTruthy()
    expect(
      screen.queryByText("The latest skills couldn't be loaded.")
    ).toBeNull()
  })

  it("shows a loading state while the session is checked", () => {
    jest.mocked(getMe).mockReturnValue(deferred<typeof alice>().promise)

    renderHome()

    expect(screen.getByLabelText("Loading")).toBeTruthy()
  })
})

describe("Home page, logged in", () => {
  it("welcomes the user with quick actions", async () => {
    await openHub()

    const actions = screen.getByRole("navigation", { name: "Quick actions" })
    const hrefs = within(actions)
      .getAllByRole("link")
      .map((link) => [link.textContent, link.getAttribute("href")])

    expect(hrefs).toEqual([
      ["Create a skill", "/skills/new"],
      ["Discover skills", "/discover"],
      ["Browse categories", "/categories"],
      ["Open profile", "/profile"],
    ])
  })

  it("shows helpful empty states for a new account", async () => {
    await openHub()

    expect(
      await within(section("Recently viewed")).findByText(
        "Skills you open will show up here."
      )
    ).toBeTruthy()
    expect(
      await within(section("Your recent skills")).findByText(
        "You haven't created any skills yet."
      )
    ).toBeTruthy()
    expect(
      within(section("Your recent skills"))
        .getByRole("link", { name: "Create your first skill" })
        .getAttribute("href")
    ).toBe("/skills/new")
    expect(
      await within(section("Saved skills")).findByText(
        "Save skills you want to come back to and they'll show up here."
      )
    ).toBeTruthy()
    expect(
      await within(section("Recommended for you")).findByText(
        "No new skills to recommend yet. Check back after the community shares more."
      )
    ).toBeTruthy()
    // Nothing stored locally, so no skill requests for recently viewed
    expect(getSkill).not.toHaveBeenCalled()
  })

  it("shows the user's own skills, private ones included", async () => {
    jest
      .mocked(getMySkills)
      .mockResolvedValue(
        page(
          [
            makeSkill(1, { user_id: 1, title: "My draft", is_public: false }),
            makeSkill(2, { user_id: 1, title: "My public skill" }),
          ],
          7
        )
      )

    await openHub()

    const mine = section("Your recent skills")
    expect(
      await within(mine).findByRole("heading", { level: 3, name: "My draft" })
    ).toBeTruthy()
    expect(within(mine).getByText("Private")).toBeTruthy()
    expect(
      within(mine)
        .getByRole("link", { name: /View profile/ })
        .getAttribute("href")
    ).toBe("/profile")
    expect(getMySkills).toHaveBeenCalledWith({ limit: 3 })
  })

  it("shows saved skills, newest three", async () => {
    jest
      .mocked(getSavedSkills)
      .mockResolvedValue([1, 2, 3, 4].map((id) => saved(makeSkill(id))))

    await openHub()

    const savedSection = section("Saved skills")
    expect(
      await within(savedSection).findByRole("link", { name: "Skill 1" })
    ).toBeTruthy()
    expect(
      within(savedSection).getByRole("link", { name: "Skill 3" })
    ).toBeTruthy()
    expect(
      within(savedSection).queryByRole("link", { name: "Skill 4" })
    ).toBeNull()
  })

  it("loads recently viewed skills and forgets ones that are gone", async () => {
    recordSkillView(1, 9)
    recordSkillView(1, 8)
    jest
      .mocked(getSkill)
      .mockImplementation((id: number) =>
        id === 8
          ? Promise.resolve(makeSkill(8, { title: "Viewed skill" }))
          : Promise.reject(apiError("Skill not found", 404))
      )

    await openHub()

    const viewed = section("Recently viewed")
    expect(
      await within(viewed).findByRole("link", { name: "Viewed skill" })
    ).toBeTruthy()
    expect(getRecentlyViewed(1)).toEqual([8])
  })

  it("doesn't repeat skills already shown in Your recent skills or Saved", async () => {
    const mine = makeSkill(3, { title: "My skill", user_id: 1, author: { id: 1, username: "alice" } })
    const kept = makeSkill(4, { title: "Saved one" })
    const fresh = makeSkill(5, { title: "Just looked" })
    for (const skill of [mine, kept, fresh]) recordSkillView(1, skill.id)
    jest.mocked(getSkill).mockImplementation((id: number) =>
      Promise.resolve([mine, kept, fresh].find((skill) => skill.id === id)!)
    )
    jest.mocked(getMySkills).mockResolvedValue(page([mine]))
    jest.mocked(getSavedSkills).mockResolvedValue([saved(kept)])

    await openHub()

    const viewed = section("Recently viewed")
    expect(await within(viewed).findByRole("link", { name: "Just looked" })).toBeTruthy()
    expect(within(viewed).queryByRole("link", { name: "My skill" })).toBeNull()
    expect(within(viewed).queryByRole("link", { name: "Saved one" })).toBeNull()
    expect(await screen.findAllByRole("link", { name: "My skill" })).toHaveLength(1)
    expect(screen.getAllByRole("link", { name: "Saved one" })).toHaveLength(1)
  })

  it("hides Recently viewed when everything in it is shown below", async () => {
    const mine = makeSkill(3, { title: "My skill", user_id: 1, author: { id: 1, username: "alice" } })
    recordSkillView(1, mine.id)
    jest.mocked(getSkill).mockResolvedValue(mine)
    jest.mocked(getMySkills).mockResolvedValue(page([mine]))

    await openHub()

    expect(await screen.findAllByRole("link", { name: "My skill" })).toHaveLength(1)
    expect(screen.queryByRole("heading", { name: "Recently viewed" })).toBeNull()
  })

  it("doesn't read whole sections aloud to screen readers as they load", async () => {
    await openHub()

    for (const name of ["Recently viewed", "Your recent skills", "Saved skills", "Recommended for you"]) {
      expect(section(name).querySelector("[aria-live]")).toBeNull()
    }
  })

  it("keeps other sections working when one fails, and retries it", async () => {
    jest
      .mocked(getSavedSkills)
      .mockRejectedValueOnce(apiError("Server error", 500))
      .mockResolvedValueOnce([saved(makeSkill(4, { title: "Saved later" }))])
    jest
      .mocked(getMySkills)
      .mockResolvedValue(page([makeSkill(1, { user_id: 1, title: "Mine" })]))

    await openHub()

    const savedSection = section("Saved skills")
    expect(
      await within(savedSection).findByText(
        "Your saved skills couldn't be loaded."
      )
    ).toBeTruthy()
    expect(
      await within(section("Your recent skills")).findByRole("link", {
        name: "Mine",
      })
    ).toBeTruthy()

    fireEvent.click(
      within(savedSection).getByRole("button", { name: "Try again" })
    )

    expect(
      await within(savedSection).findByRole("link", { name: "Saved later" })
    ).toBeTruthy()
  })

  it("shows an error when no recently viewed skill can be loaded", async () => {
    recordSkillView(1, 8)
    jest.mocked(getSkill).mockRejectedValue(apiError("Server error", 500))

    await openHub()

    expect(
      await within(section("Recently viewed")).findByText(
        "Your recently viewed skills couldn't be loaded."
      )
    ).toBeTruthy()
    // A server error is not proof the skill is gone, so the history stays
    expect(getRecentlyViewed(1)).toEqual([8])
  })

  it("recommends new skills from the user's most used category, skipping their own and saved", async () => {
    jest
      .mocked(getSavedSkills)
      .mockResolvedValue([
        saved(makeSkill(20, { category_id: 2 })),
        saved(makeSkill(21, { category_id: 2 })),
      ])
    jest
      .mocked(getMySkills)
      .mockResolvedValue(page([makeSkill(1, { user_id: 1, category_id: 1 })]))
    jest
      .mocked(getSkills)
      .mockResolvedValue(
        page([
          makeSkill(20, { category_id: 2 }),
          makeSkill(30, { category_id: 2, user_id: 1, title: "Own skill" }),
          makeSkill(31, { category_id: 2, title: "Fresh pick" }),
        ])
      )

    await openHub()

    const recommended = section("Recommended for you")
    expect(
      await within(recommended).findByRole("link", { name: "Fresh pick" })
    ).toBeTruthy()
    expect(
      within(recommended).queryByRole("link", { name: "Skill 20" })
    ).toBeNull()
    expect(
      within(recommended).queryByRole("link", { name: "Own skill" })
    ).toBeNull()
    expect(
      within(recommended).getByText(
        "New in Coding, based on skills you saved and created."
      )
    ).toBeTruthy()
    expect(getSkills).toHaveBeenCalledWith({
      category_id: 2,
      sort: "newest",
      limit: 20,
    })
  })

  it("falls back to the newest community skills when the category has nothing new", async () => {
    jest
      .mocked(getSavedSkills)
      .mockResolvedValue([saved(makeSkill(20, { category_id: 2 }))])
    jest
      .mocked(getSkills)
      .mockResolvedValueOnce(page([makeSkill(20, { category_id: 2 })]))
      .mockResolvedValueOnce(page([makeSkill(40, { title: "Community pick" })]))

    await openHub()

    const recommended = section("Recommended for you")
    expect(
      await within(recommended).findByRole("link", { name: "Community pick" })
    ).toBeTruthy()
    expect(
      within(recommended).getByText("New from the community.")
    ).toBeTruthy()
    expect(getSkills).toHaveBeenLastCalledWith({ sort: "newest", limit: 20 })
  })

  it("still recommends skills when saved and own skills fail to load", async () => {
    jest.mocked(getSavedSkills).mockRejectedValue(apiError("Server error", 500))
    jest.mocked(getMySkills).mockRejectedValue(apiError("Server error", 500))
    jest
      .mocked(getSkills)
      .mockResolvedValue(page([makeSkill(40, { title: "Community pick" })]))

    await openHub()

    expect(
      await within(section("Recommended for you")).findByRole("link", {
        name: "Community pick",
      })
    ).toBeTruthy()
  })
})

describe("Discover page", () => {
  it("keeps public discovery on its own route", async () => {
    jest.mocked(getSkills).mockResolvedValue(page([makeSkill(5)]))

    render(
      <AuthProvider>
        <DiscoverPage />
      </AuthProvider>
    )

    expect(
      screen.getByRole("heading", { level: 1, name: "Discover Skills" })
    ).toBeTruthy()
    await waitFor(() =>
      expect(screen.getByRole("link", { name: "Skill 5" })).toBeTruthy()
    )
  })
})
