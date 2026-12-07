import { render, screen } from "@testing-library/react"
import type { Skill } from "@/api/skills"
import { SkillCard } from "@/components/skills/SkillCard"
import { categoryColor } from "@/lib/categoryColor"

const skill: Skill = {
  id: 7,
  title: "Budget my month",
  description: "Builds a monthly budget",
  content: "You are a budgeting assistant.",
  current_version: 1,
  parent_skill_id: null,
  user_id: 1,
  author: { id: 1, username: "alice" },
  category_id: 2,
  is_public: true,
  tags: [],
  average_rating: null,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
}

describe("SkillCard", () => {
  it("shows the author and says when there are no ratings", () => {
    render(<SkillCard skill={skill} categoryName="Finance" />)

    expect(screen.getByRole("link", { name: "Budget my month" }).getAttribute("href")).toBe("/skills/7")
    expect(screen.getByText("by @alice")).toBeTruthy()
    expect(screen.getByText("No ratings yet")).toBeTruthy()
  })

  it("shows the category name in a band with that category's colour", () => {
    render(<SkillCard skill={skill} categoryName="Finance" />)

    const band = screen.getByText("Finance").closest("[data-slot=category-band]")
    expect(band?.className).toContain(categoryColor(skill.category_id, "Finance").bg)
  })

  it("wraps a long title instead of cutting it off", () => {
    render(<SkillCard skill={skill} />)

    expect(screen.getByRole("heading", { level: 2 }).className).toContain("break-words")
  })

  it("shows the average rating when there is one", () => {
    render(<SkillCard skill={{ ...skill, average_rating: 4.25 }} />)

    expect(screen.getByText(/4\.3/)).toBeTruthy()
    expect(screen.queryByText("No ratings yet")).toBeNull()
  })

  it("tells the skill page where it was opened from", () => {
    render(<SkillCard skill={skill} from="/profile" />)

    expect(screen.getByRole("link").getAttribute("href")).toBe(`/skills/${skill.id}?from=%2Fprofile`)
  })

  it("links straight to the skill without a from page", () => {
    render(<SkillCard skill={skill} />)

    expect(screen.getByRole("link").getAttribute("href")).toBe(`/skills/${skill.id}`)
  })

  it("shows up to three tags and how many more there are", () => {
    render(
      <SkillCard
        skill={{ ...skill, tags: ["ai", "budgeting", "money", "planning", "tips"] }}
      />
    )

    const tags = screen.getByRole("list", { name: "Tags" })
    expect(tags.textContent).toBe("aibudgetingmoney+2 more")
  })

  it("shows no tag list for an untagged skill", () => {
    render(<SkillCard skill={skill} />)

    expect(screen.queryByRole("list", { name: "Tags" })).toBeNull()
  })
})

describe("SkillCard options", () => {
  it("marks private skills", () => {
    render(<SkillCard skill={{ ...skill, is_public: false }} />)

    expect(screen.getByText("Private")).toBeTruthy()
  })

  it("uses an h2 title by default and h3 when asked", () => {
    const { unmount } = render(<SkillCard skill={skill} />)
    expect(screen.getByRole("heading", { level: 2, name: "Budget my month" })).toBeTruthy()
    unmount()

    render(<SkillCard skill={skill} headingLevel="h3" />)
    expect(screen.getByRole("heading", { level: 3, name: "Budget my month" })).toBeTruthy()
  })
})
