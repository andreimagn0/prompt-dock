import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { toast } from "sonner"
import { AuthProvider } from "@/context/AuthContext"
import { getMe } from "@/api/auth"
import { getSkill, type Skill } from "@/api/skills"
import { getForks, type ForkedSkill } from "@/api/community"
import { getCategories } from "@/api/categories"
import { SkillForks } from "@/components/skills/SkillForks"

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  usePathname: () => "/",
}))
jest.mock("sonner", () => ({ toast: { success: jest.fn(), error: jest.fn() } }))
jest.mock("@/api/auth", () => ({ login: jest.fn(), getMe: jest.fn() }))
jest.mock("@/api/skills", () => ({ getSkill: jest.fn() }))
jest.mock("@/api/categories", () => ({ getCategories: jest.fn() }))
jest.mock("@/api/community", () => ({ getForks: jest.fn(), createFork: jest.fn() }))

const original: Skill = {
  id: 7,
  title: "Cold email rewriter",
  description: "Rewrites cold emails",
  content: "Original prompt for {{topic}}",
  current_version: 1,
  parent_skill_id: null,
  user_id: 1,
  author: { id: 1, username: "jay" },
  category_id: 2,
  is_public: true,
  tags: [],
  average_rating: null,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
}

const fork = (id: number, username: string, rating: number | null): ForkedSkill => ({
  id,
  title: `Fork ${id}`,
  description: `by ${username}`,
  content: `${username}'s prompt for {{topic}}`,
  current_version: 1,
  is_public: true,
  average_rating: rating,
  created_at: `2026-02-0${id - 10}T00:00:00Z`,
  author: { id, username },
})

beforeEach(() => {
  jest.mocked(getMe).mockRejectedValue(new Error("Not logged in"))
  jest.mocked(getSkill).mockResolvedValue(original)
  jest.mocked(getCategories).mockResolvedValue([{ id: 2, name: "Sales", description: null }])
  jest.mocked(getForks).mockResolvedValue([fork(11, "kai", 4.5), fork(12, "sam", 4.8)])
})

function renderForks() {
  render(
    <AuthProvider>
      <SkillForks skillId={7} />
    </AuthProvider>
  )
}

it("compares the top rated fork with the original", async () => {
  renderForks()

  expect(await screen.findByRole("heading", { level: 1, name: "2 forks" })).toBeTruthy()
  expect(screen.getByRole("heading", { name: "Original (@jay) vs @sam’s fork" })).toBeTruthy()
  expect(screen.getByText(/Original prompt/)).toBeTruthy()
  expect(screen.getByText(/sam's prompt/)).toBeTruthy()
  expect(screen.getByRole("link", { name: "Open fork" }).getAttribute("href")).toBe("/skills/12")
})

it("renders a navigable remix tree with version and visibility metadata", async () => {
  renderForks()
  const tree = await screen.findByRole("list", { name: "Skill remix lineage" })
  expect(within(tree).getByRole("link", { name: original.title })).toBeTruthy()
  expect(within(tree).getByRole("link", { name: "Fork 11" }).getAttribute("href")).toBe("/skills/11")
  expect(tree.textContent).toContain("version 1")
  expect(tree.textContent).toContain("Public")
})

it("loads multiple levels of visible descendants", async () => {
  jest.mocked(getForks).mockImplementation(async (id) => {
    if (id === 7) return [fork(11, "kai", 4.5)]
    if (id === 11) return [fork(13, "lee", null)]
    return []
  })
  renderForks()
  const lineage = await screen.findByRole("list", { name: "Skill remix lineage" })
  expect(within(lineage).getByRole("link", { name: "Fork 13" }).getAttribute("href")).toBe("/skills/13")
  expect(getForks).toHaveBeenCalledWith(11)
})

it("switches the comparison when another fork is picked", async () => {
  renderForks()

  fireEvent.click(await screen.findByRole("button", { name: /@kai/ }))

  expect(screen.getByRole("heading", { name: "Original (@jay) vs @kai’s fork" })).toBeTruthy()
  expect(screen.getByText(/kai's prompt/)).toBeTruthy()
})

it("applies shared inputs and highlights the completed fork difference", async () => {
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: jest.fn().mockResolvedValue(undefined) } })
  renderForks()
  fireEvent.change(await screen.findByLabelText("topic"), { target: { value: "solar power" } })
  const originalResult = screen.getByRole("region", { name: "Completed original skill: Cold email rewriter" })
  const forkResult = screen.getByRole("region", { name: "Completed fork: Fork 12" })
  expect(originalResult.textContent).toContain("Original prompt for solar power")
  expect(forkResult.textContent).toContain("sam's prompt for solar power")
  expect(within(originalResult).getByText(/Original prompt/).className).toContain("bg-amber-100")
  fireEvent.click(within(forkResult).getByRole("button", { name: "Copy result" }))
  expect(navigator.clipboard.writeText).toHaveBeenCalledWith("sam's prompt for solar power")
  await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Result copied"))
})

it("says when there are no forks", async () => {
  jest.mocked(getForks).mockResolvedValue([])
  renderForks()

  expect(await screen.findByRole("heading", { level: 1, name: "0 forks" })).toBeTruthy()
  expect(screen.getByText(/Nobody has forked/)).toBeTruthy()
})
