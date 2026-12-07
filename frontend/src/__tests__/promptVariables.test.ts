import { applyPromptVariables, findVariables } from "@/lib/promptVariables"

describe("prompt variable completion", () => {
  it("uses the same supplied values for single and double brace variables", () => {
    const content = "Write for {audience}; budget {{amount}}."
    const values = { audience: "engineers", amount: "$500" }

    expect(findVariables(content)).toEqual(["audience", "amount"])
    expect(applyPromptVariables(content, values)).toBe("Write for engineers; budget $500.")
  })

  it("leaves unprovided variables available in the completed prompt", () => {
    expect(applyPromptVariables("Hello {{name}}", {})).toBe("Hello {{name}}")
  })
})
