import { render, screen } from "@testing-library/react"
import type { Skill } from "@/api/skills"
import { SkillCard } from "@/components/skills/SkillCard"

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

  it("shows the average rating when there is one", () => {
    render(<SkillCard skill={{ ...skill, average_rating: 4.25 }} />)

    expect(screen.getByText(/4\.3/)).toBeTruthy()
    expect(screen.queryByText("No ratings yet")).toBeNull()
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
