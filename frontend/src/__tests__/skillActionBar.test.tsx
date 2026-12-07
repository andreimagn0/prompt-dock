import { fireEvent, render, screen } from "@testing-library/react"
import { SkillActionBar } from "@/components/skills/SkillActionBar"
import type { Skill } from "@/api/skills"

const skill = {
  id: 7,
  title: "Budget my month",
  description: "Builds a monthly budget",
  content: "You are a budgeting assistant.",
} as Skill

describe("SkillActionBar", () => {
  beforeEach(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: jest.fn().mockResolvedValue(undefined) },
    })
  })

  it("exposes the skill actions and versions only to its owner", () => {
    const { rerender } = render(<SkillActionBar skill={skill} isOwner={false} />)

    expect(screen.getByRole("navigation", { name: "Skill actions" })).toBeTruthy()
    expect(screen.getByRole("link", { name: "Save" }).getAttribute("href")).toBe("#save-skill")
    expect(screen.queryByRole("link", { name: "View versions" })).toBeNull()

    rerender(<SkillActionBar skill={skill} isOwner />)
    expect(screen.getByRole("link", { name: "View versions" }).getAttribute("href")).toBe("#skill-versions")
  })

  it("copies skill content and reports success accessibly", async () => {
    render(<SkillActionBar skill={skill} isOwner={false} />)
    fireEvent.click(screen.getByRole("button", { name: "Copy" }))

    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(skill.content)
    expect((await screen.findByRole("status")).textContent).toBe("Skill copied.")
  })
})
