import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import {
  createCollection,
  deleteCollection,
  getCollection,
  getCollections,
  removeFromCollection,
  renameCollection,
  type Collection,
} from "@/api/collections"
import { getCategories } from "@/api/categories"
import type { Skill } from "@/api/skills"
import { CollectionsSection } from "@/components/collections/CollectionsSection"
import CollectionPage from "@/app/(main)/(protected)/collections/[collectionId]/page"
import { apiError } from "./helpers"

jest.mock("next/navigation", () => ({
  useParams: () => ({ collectionId: "4" }),
}))

jest.mock("@/api/collections", () => ({
  getCollections: jest.fn(),
  createCollection: jest.fn(),
  renameCollection: jest.fn(),
  deleteCollection: jest.fn(),
  getCollection: jest.fn(),
  removeFromCollection: jest.fn(),
}))

jest.mock("@/api/categories", () => ({ getCategories: jest.fn() }))

const school: Collection = { id: 4, name: "School", created_at: "2026-12-01", skill_ids: [1, 2] }
const work: Collection = { id: 5, name: "Work", created_at: "2026-12-02", skill_ids: [] }

const skill: Skill = {
  id: 1, title: "Study plan generator", description: "Plans revision", content: "...",
  current_version: 1, parent_skill_id: null, user_id: 2, author: { id: 2, username: "bob" },
  category_id: 1, is_public: true, average_rating: null, created_at: "2026-01-01", updated_at: "2026-01-01", tags: [],
}

beforeEach(() => {
  jest.clearAllMocks()
  jest.mocked(getCollections).mockResolvedValue([school, work])
  jest.mocked(getCategories).mockResolvedValue([])
})

describe("CollectionsSection", () => {
  it("lists collections with how many skills each holds", async () => {
    render(<CollectionsSection />)

    const link = await screen.findByRole("link", { name: /School/ })
    expect(link.getAttribute("href")).toBe("/collections/4")
    expect(link.textContent).toContain("2 skills")
    expect(screen.getByRole("link", { name: /Work/ }).textContent).toContain("0 skills")
  })

  it("explains collections when there are none", async () => {
    jest.mocked(getCollections).mockResolvedValue([])
    render(<CollectionsSection />)

    expect(await screen.findByText(/No collections yet/)).toBeTruthy()
  })

  it("creates a collection and shows it", async () => {
    jest.mocked(createCollection).mockResolvedValue({ id: 6, name: "Coding", created_at: "2026-12-03", skill_ids: [] })
    render(<CollectionsSection />)
    await screen.findByRole("link", { name: /School/ })

    fireEvent.change(screen.getByLabelText("New collection name"), { target: { value: "Coding" } })
    fireEvent.click(screen.getByRole("button", { name: "Create" }))

    expect(await screen.findByRole("link", { name: /Coding/ })).toBeTruthy()
    expect(createCollection).toHaveBeenCalledWith("Coding")
    expect((screen.getByLabelText("New collection name") as HTMLInputElement).value).toBe("")
  })

  it("shows the error when a collection can't be created", async () => {
    jest.mocked(createCollection).mockRejectedValue(apiError("You already have a collection with that name.", 409))
    render(<CollectionsSection />)
    await screen.findByRole("link", { name: /School/ })

    fireEvent.change(screen.getByLabelText("New collection name"), { target: { value: "school" } })
    fireEvent.click(screen.getByRole("button", { name: "Create" }))

    expect((await screen.findByRole("alert")).textContent).toContain("already have a collection")
  })

  it("renames a collection", async () => {
    jest.mocked(renameCollection).mockResolvedValue({ ...school, name: "Uni" })
    render(<CollectionsSection />)
    await screen.findByRole("link", { name: /School/ })

    fireEvent.click(screen.getByRole("button", { name: "Rename School" }))
    fireEvent.change(screen.getByLabelText("New name for School"), { target: { value: "Uni" } })
    fireEvent.click(screen.getByRole("button", { name: "Save" }))

    expect(await screen.findByRole("link", { name: /Uni/ })).toBeTruthy()
    expect(renameCollection).toHaveBeenCalledWith(4, "Uni")
  })

  it("asks before deleting a collection, then removes it", async () => {
    jest.mocked(deleteCollection).mockResolvedValue({} as never)
    render(<CollectionsSection />)
    await screen.findByRole("link", { name: /School/ })

    fireEvent.click(screen.getByRole("button", { name: "Delete School" }))
    const dialog = await screen.findByRole("alertdialog")
    expect(dialog.textContent).toContain("The skills in it are not deleted.")
    expect(deleteCollection).not.toHaveBeenCalled()

    fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }))

    await waitFor(() => expect(screen.queryByRole("link", { name: /School/ })).toBeNull())
    expect(deleteCollection).toHaveBeenCalledWith(4)
  })
})

describe("Collection page", () => {
  it("shows the collection's skills", async () => {
    jest.mocked(getCollection).mockResolvedValue({ id: 4, name: "School", created_at: "2026-12-01", skills: [skill] })
    render(<CollectionPage />)

    expect(await screen.findByRole("heading", { level: 1, name: "School" })).toBeTruthy()
    expect(screen.getByRole("heading", { name: "Study plan generator" })).toBeTruthy()
    expect(getCollection).toHaveBeenCalledWith(4)
  })

  it("removes a skill from the collection", async () => {
    jest.mocked(getCollection).mockResolvedValue({ id: 4, name: "School", created_at: "2026-12-01", skills: [skill] })
    jest.mocked(removeFromCollection).mockResolvedValue({} as never)
    render(<CollectionPage />)
    await screen.findByRole("heading", { name: "Study plan generator" })

    fireEvent.click(screen.getByRole("button", { name: "Remove Study plan generator" }))

    await waitFor(() => expect(screen.queryByRole("heading", { name: "Study plan generator" })).toBeNull())
    expect(removeFromCollection).toHaveBeenCalledWith(4, 1)
    expect(screen.getByText(/Nothing here yet/)).toBeTruthy()
  })

  it("says when the collection doesn't exist", async () => {
    jest.mocked(getCollection).mockRejectedValue(apiError("Collection not found.", 404))
    render(<CollectionPage />)

    expect(await screen.findByText("Collection not found.")).toBeTruthy()
  })
})
