import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { getCategories } from "@/api/categories"
import { getSkills } from "@/api/skills"
import { SkillDiscovery } from "@/components/skills/SkillDiscovery"

jest.mock("@/api/categories", () => ({ getCategories: jest.fn() }))
jest.mock("@/api/skills", () => ({ getSkills: jest.fn() }))

beforeEach(() => {
  jest.clearAllMocks()
  jest.mocked(getCategories).mockResolvedValue([
    { id: 1, name: "Studying", description: null, created_at: "", updated_at: "" },
    { id: 2, name: "Cooking", description: null, created_at: "", updated_at: "" },
  ] as never)
  jest.mocked(getSkills).mockResolvedValue({ data: [], total: 0, page: 1, limit: 9 } as never)
})

describe("SkillDiscovery category chips", () => {
  it("filters the list when a category chip is picked", async () => {
    render(<SkillDiscovery />)

    const group = await screen.findByRole("group", { name: "Filter by category" })
    fireEvent.click(await screen.findByRole("button", { name: "Cooking" }))

    await waitFor(() =>
      expect(getSkills).toHaveBeenLastCalledWith(
        expect.objectContaining({ category_id: 2 }),
        expect.anything()
      )
    )
    expect(group.querySelector("[aria-pressed=true]")?.textContent).toBe("Cooking")
  })

  it("shows every skill again when All is picked", async () => {
    render(<SkillDiscovery />)

    fireEvent.click(await screen.findByRole("button", { name: "Cooking" }))
    fireEvent.click(screen.getByRole("button", { name: "All" }))

    await waitFor(() =>
      expect(getSkills).toHaveBeenLastCalledWith(
        expect.objectContaining({ category_id: undefined }),
        expect.anything()
      )
    )
  })
})
