import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { toast } from "sonner"
import { SkillActionBar } from "@/components/skills/SkillActionBar"
import type { Skill } from "@/api/skills"

jest.mock("sonner", () => ({ toast: { success: jest.fn(), error: jest.fn() } }))

const skill = {
  id: 7,
  title: "Budget my month",
  description: "Builds a monthly budget",
  content: "You are a budgeting assistant.",
} as Skill

const links = () => screen.queryAllByRole("link").map((link) => link.textContent?.trim())

describe("SkillActionBar", () => {
  beforeEach(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: jest.fn().mockResolvedValue(undefined) },
    })
  })

  it("shows only copy and share when logged out", () => {
    render(<SkillActionBar skill={skill} isOwner={false} loggedIn={false} />)

    expect(screen.getByRole("button", { name: "Copy" })).toBeTruthy()
    expect(screen.getByRole("button", { name: "Share" })).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Use" })).toBeNull()
    expect(links()).toEqual([])
  })

  it("lets a logged-in user jump to save, fork and rate", () => {
    render(<SkillActionBar skill={skill} isOwner={false} loggedIn />)

    expect(links()).toEqual(["Save", "Fork", "Rate"])
    expect(screen.getByRole("link", { name: "Save" }).getAttribute("href")).toBe("#save-skill")
  })

  it("shows versions instead of rating to the owner", () => {
    render(<SkillActionBar skill={skill} isOwner loggedIn />)

    expect(links()).toEqual(["Save", "Fork", "View versions"])
  })

  it("copies the skill and says so", async () => {
    render(<SkillActionBar skill={skill} isOwner={false} loggedIn={false} />)
    fireEvent.click(screen.getByRole("button", { name: "Copy" }))

    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(skill.content)
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Skill copied"))
  })
})
