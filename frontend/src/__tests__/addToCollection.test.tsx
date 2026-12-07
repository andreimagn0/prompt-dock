import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import {
  addToCollection,
  createCollection,
  getCollections,
  removeFromCollection,
} from "@/api/collections"
import { AddToCollection } from "@/components/collections/AddToCollection"
import { apiError } from "./helpers"

jest.mock("@/api/collections", () => ({
  getCollections: jest.fn(),
  createCollection: jest.fn(),
  addToCollection: jest.fn(),
  removeFromCollection: jest.fn(),
}))

const school = { id: 4, name: "School", created_at: "2026-12-01", skill_ids: [7] }
const work = { id: 5, name: "Work", created_at: "2026-12-02", skill_ids: [] }

beforeEach(() => {
  jest.clearAllMocks()
  jest.mocked(getCollections).mockResolvedValue([school, work])
})

async function open() {
  render(<AddToCollection skillId={7} />)
  const toggle = screen.getByRole("button", { name: "Add to collection" })
  expect(toggle.getAttribute("aria-expanded")).toBe("false")
  fireEvent.click(toggle)
  expect(toggle.getAttribute("aria-expanded")).toBe("true")
  return (await screen.findByRole("checkbox", { name: "School" })) as HTMLInputElement
}

describe("AddToCollection", () => {
  it("ticks the collections that already hold the skill", async () => {
    const schoolBox = await open()

    expect(schoolBox.checked).toBe(true)
    expect((screen.getByRole("checkbox", { name: "Work" }) as HTMLInputElement).checked).toBe(false)
  })

  it("adds the skill when a collection is ticked", async () => {
    jest.mocked(addToCollection).mockResolvedValue({ ...work, skill_ids: [7] })
    await open()

    const workBox = screen.getByRole("checkbox", { name: "Work" }) as HTMLInputElement
    fireEvent.click(workBox)

    await waitFor(() => expect(workBox.checked).toBe(true))
    expect(addToCollection).toHaveBeenCalledWith(5, 7)
  })

  it("removes the skill when a collection is unticked", async () => {
    jest.mocked(removeFromCollection).mockResolvedValue({} as never)
    const schoolBox = await open()

    fireEvent.click(schoolBox)

    await waitFor(() => expect(schoolBox.checked).toBe(false))
    expect(removeFromCollection).toHaveBeenCalledWith(4, 7)
  })

  it("shows the error and keeps the box as it was when a change fails", async () => {
    jest.mocked(addToCollection).mockRejectedValue(apiError("Skill not found.", 404))
    await open()

    const workBox = screen.getByRole("checkbox", { name: "Work" }) as HTMLInputElement
    fireEvent.click(workBox)

    expect((await screen.findByRole("alert")).textContent).toContain("Skill not found.")
    expect(workBox.checked).toBe(false)
  })

  it("creates a collection and adds the skill to it", async () => {
    jest.mocked(createCollection).mockResolvedValue({ id: 6, name: "Coding", created_at: "2026-12-03", skill_ids: [] })
    jest.mocked(addToCollection).mockResolvedValue({ id: 6, name: "Coding", created_at: "2026-12-03", skill_ids: [7] })
    await open()

    fireEvent.change(screen.getByLabelText("New collection name"), { target: { value: "Coding" } })
    fireEvent.click(screen.getByRole("button", { name: "Create and add" }))

    const codingBox = (await screen.findByRole("checkbox", { name: "Coding" })) as HTMLInputElement
    expect(codingBox.checked).toBe(true)
    expect(createCollection).toHaveBeenCalledWith("Coding")
    expect(addToCollection).toHaveBeenCalledWith(6, 7)
  })
})
