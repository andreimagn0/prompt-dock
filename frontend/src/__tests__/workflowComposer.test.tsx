import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { WorkflowComposer } from "@/components/workflows/WorkflowComposer"
import { getMySkills } from "@/api/users"
import { getSkills, type Skill } from "@/api/skills"
import { createWorkflow, getWorkflows } from "@/api/workflows"

jest.mock("@/api/users", () => ({ getMySkills: jest.fn() }))
jest.mock("@/api/skills", () => ({ getSkills: jest.fn() }))
jest.mock("@/api/workflows", () => ({ getWorkflows: jest.fn(), createWorkflow: jest.fn(), updateWorkflow: jest.fn() }))

const skills: Skill[] = [
  { id: 1, title: "Research", description: "Find sources", content: "Find {{topic}}", current_version: 1, parent_skill_id: null, user_id: 1, author: { id: 1, username: "alice" }, category_id: 1, is_public: true, tags: [], average_rating: null, created_at: "2026-01-01", updated_at: "2026-01-01" },
  { id: 2, title: "Summarize", description: "Summarize sources", content: "Summarize {{sources}}", current_version: 1, parent_skill_id: null, user_id: 1, author: { id: 1, username: "alice" }, category_id: 1, is_public: false, tags: [], average_rating: null, created_at: "2026-01-01", updated_at: "2026-01-01" },
]

beforeEach(() => {
  jest.clearAllMocks()
  jest.mocked(getMySkills).mockResolvedValue({ data: [skills[1]], page: 1, limit: 100, total: 1 })
  jest.mocked(getSkills).mockResolvedValue({ data: [skills[0]], page: 1, limit: 100, total: 1 })
  jest.mocked(getWorkflows).mockResolvedValue([])
  jest.mocked(createWorkflow).mockImplementation(async (data) => ({ id: 9, owner_id: 1, ...data, created_at: "2026-01-01", updated_at: "2026-01-01" }))
})

describe("WorkflowComposer", () => {
  it("saves the ordered, renamed steps", async () => {
    render(<WorkflowComposer />)
    const picker = await screen.findByRole("combobox", { name: "Add a skill" })
    fireEvent.change(picker, { target: { value: "1" } })
    fireEvent.change(picker, { target: { value: "2" } })
    fireEvent.change(screen.getByRole("textbox", { name: "Title" }), { target: { value: "Research flow" } })
    fireEvent.click(screen.getByRole("button", { name: "Save workflow" }))

    await waitFor(() => expect(createWorkflow).toHaveBeenCalledWith({
      title: "Research flow",
      description: "",
      steps: [{ skill_id: 1, name: "Research" }, { skill_id: 2, name: "Summarize" }],
    }))
    expect((await screen.findByRole("status")).textContent).toBe("Workflow saved.")
  })

  it("lets a user reorder and remove steps without removing the source skill", async () => {
    render(<WorkflowComposer />)
    const picker = await screen.findByRole("combobox", { name: "Add a skill" })
    fireEvent.change(picker, { target: { value: "1" } })
    fireEvent.change(picker, { target: { value: "2" } })
    fireEvent.click(screen.getByRole("button", { name: "Move step 2 up" }))
    const ordered = screen.getByRole("list", { name: "Ordered workflow steps" })
    expect(within(ordered).getByRole("link", { name: "Summarize" })).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Remove step 1" }))
    expect(within(ordered).getAllByRole("listitem")).toHaveLength(1)
  })

  it("joins the steps with arrows that follow reordering", async () => {
    const { container } = render(<WorkflowComposer />)
    const picker = await screen.findByRole("combobox", { name: "Add a skill" })
    fireEvent.change(picker, { target: { value: "1" } })
    expect(container.querySelectorAll("[data-slot=step-arrow]")).toHaveLength(0)

    fireEvent.change(picker, { target: { value: "2" } })
    expect(container.querySelectorAll("[data-slot=step-arrow]")).toHaveLength(1)

    // the arrow always sits between steps, never above the first
    fireEvent.click(screen.getByRole("button", { name: "Move step 2 up" }))
    const [first, second] = within(screen.getByRole("list", { name: "Ordered workflow steps" })).getAllByRole("listitem")
    expect(first.querySelector("[data-slot=step-arrow]")).toBeNull()
    expect(second.querySelector("[data-slot=step-arrow]")).not.toBeNull()
  })

  it("says dynamic diagrams are coming", async () => {
    render(<WorkflowComposer />)

    expect(await screen.findByRole("heading", { name: "Dynamic diagrams coming soon" })).toBeTruthy()
  })
})
