import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { PersonalWorkspace } from "@/components/workspaces/PersonalWorkspace"
import { getMySkills } from "@/api/users"
import { getSkills, type Skill } from "@/api/skills"
import { createWorkspace, getWorkspaces } from "@/api/workspaces"

jest.mock("@/api/users", () => ({ getMySkills: jest.fn() }))
jest.mock("@/api/skills", () => ({ getSkills: jest.fn() }))
jest.mock("@/api/workspaces", () => ({ getWorkspaces: jest.fn(), createWorkspace: jest.fn(), updateWorkspace: jest.fn() }))
jest.mock("@/context/AuthContext", () => ({ useAuth: () => ({ user: { id: 1 } }) }))

const skill: Skill = {
  id: 1, title: "Research", description: "Find sources", content: "Find {{topic}}", current_version: 1,
  parent_skill_id: null, user_id: 1, author: { id: 1, username: "alice" }, category_id: 1,
  is_public: false, tags: [], average_rating: null, created_at: "2026-01-01", updated_at: "2026-01-01",
}

beforeEach(() => {
  jest.clearAllMocks()
  jest.mocked(getMySkills).mockResolvedValue({ data: [skill], page: 1, limit: 100, total: 1 })
  jest.mocked(getSkills).mockResolvedValue({ data: [], page: 1, limit: 100, total: 0 })
  jest.mocked(getWorkspaces).mockResolvedValue([])
  jest.mocked(createWorkspace).mockImplementation(async (data) => ({ id: 8, owner_id: 1, ...data, created_at: "2026-01-01", updated_at: "2026-01-01" }))
})

describe("PersonalWorkspace", () => {
  it("saves an ordered private board of pinned skills", async () => {
    render(<PersonalWorkspace />)
    fireEvent.change(await screen.findByRole("combobox", { name: "Pin a skill" }), { target: { value: "1" } })
    fireEvent.change(screen.getByRole("textbox", { name: "Board name" }), { target: { value: "Research project" } })
    fireEvent.click(screen.getByRole("button", { name: "Save workspace" }))
    await waitFor(() => expect(createWorkspace).toHaveBeenCalledWith({ title: "Research project", description: "", skill_ids: [1] }))
    expect((await screen.findByRole("status")).textContent).toBe("Workspace saved.")
  })

  it("can remove a pin while keeping the skill page available", async () => {
    render(<PersonalWorkspace />)
    fireEvent.change(await screen.findByRole("combobox", { name: "Pin a skill" }), { target: { value: "1" } })
    const pins = screen.getByRole("list", { name: "Pinned skills" })
    expect(within(pins).getByRole("link", { name: "Research" }).getAttribute("href")).toBe("/skills/1")
    fireEvent.click(screen.getByRole("button", { name: "Remove pinned skill 1" }))
    expect(screen.queryByRole("list", { name: "Pinned skills" })).toBeNull()
    expect(screen.getByRole("option", { name: "Research" })).toBeTruthy()
  })
})
