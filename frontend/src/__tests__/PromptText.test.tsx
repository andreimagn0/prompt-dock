import { render, screen } from "@testing-library/react"
import { PromptText } from "@/components/skills/PromptText"

describe("PromptText", () => {
  it("shows the whole prompt text", () => {
    const { container } = render(<PromptText text="Plan 5 dinners using {ingredients}." />)

    expect(container.textContent).toBe("Plan 5 dinners using {ingredients}.")
  })

  it("marks each {variable} so it stands out", () => {
    render(<PromptText text="Use {ingredients} for {people} people." />)

    expect(screen.getByText("{ingredients}").getAttribute("data-slot")).toBe("prompt-variable")
    expect(screen.getByText("{people}").getAttribute("data-slot")).toBe("prompt-variable")
  })

  it("leaves text without variables as it is", () => {
    const { container } = render(<PromptText text="No blanks here." />)

    expect(container.querySelector("[data-slot=prompt-variable]")).toBeNull()
  })

  it("marks {{double}} variables as one blank", () => {
    render(<PromptText text="Write about {{ topic }} today." />)

    expect(screen.getByText("{{ topic }}").getAttribute("data-slot")).toBe("prompt-variable")
  })

  it("matches the quality checklist: code and JSON braces aren't variables", () => {
    const { container } = render(
      <PromptText text={'Return {"score": 1} and run { return x }.'} />
    )

    expect(container.querySelector("[data-slot=prompt-variable]")).toBeNull()
  })
})
