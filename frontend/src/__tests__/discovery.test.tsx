import { fireEvent, render, screen } from "@testing-library/react"
import { getCategories } from "@/api/categories"
import { getSkills } from "@/api/skills"
import { getTags } from "@/api/tags"
import { SkillDiscovery } from "@/components/skills/SkillDiscovery"

// Discovery keeps its filters in the URL, so picking a chip pushes a new URL
const mockPush = jest.fn()
let mockSearch = ""
jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
  usePathname: () => "/discover",
  useSearchParams: () => new URLSearchParams(mockSearch),
}))

jest.mock("@/api/categories", () => ({ getCategories: jest.fn() }))
jest.mock("@/api/skills", () => ({ getSkills: jest.fn() }))
jest.mock("@/api/tags", () => ({ getTags: jest.fn() }))

beforeEach(() => {
  jest.clearAllMocks()
  mockSearch = ""
  jest.mocked(getCategories).mockResolvedValue([
    { id: 1, name: "Studying", description: null, created_at: "", updated_at: "" },
    { id: 2, name: "Cooking", description: null, created_at: "", updated_at: "" },
  ] as never)
  jest.mocked(getSkills).mockResolvedValue({ data: [], total: 0, page: 1, limit: 10 } as never)
  jest.mocked(getTags).mockResolvedValue([])
})

describe("SkillDiscovery category chips", () => {
  it("filters by a category when its chip is picked", async () => {
    render(<SkillDiscovery />)

    await screen.findByRole("group", { name: "Filter by category" })
    fireEvent.click(await screen.findByRole("button", { name: "Cooking" }))

    expect(mockPush).toHaveBeenLastCalledWith("/discover?category_id=2", { scroll: false })
  })

  it("marks the chip for the category in the URL", async () => {
    mockSearch = "category_id=2"
    render(<SkillDiscovery />)

    const group = await screen.findByRole("group", { name: "Filter by category" })
    await screen.findByRole("button", { name: "Cooking" })
    expect(group.querySelector("[aria-pressed=true]")?.textContent).toBe("Cooking")
  })

  it("shows every skill again when All is picked", async () => {
    mockSearch = "category_id=2"
    render(<SkillDiscovery />)

    await screen.findByRole("button", { name: "Cooking" })
    fireEvent.click(screen.getByRole("button", { name: "All" }))

    expect(mockPush).toHaveBeenLastCalledWith("/discover", { scroll: false })
  })
})
