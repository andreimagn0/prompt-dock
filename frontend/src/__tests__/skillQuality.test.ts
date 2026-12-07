import {
  checkSkillQuality,
  findVariables,
  openRecommendations,
  type QualityCheckId,
  type SkillDraft,
} from "@/lib/skillQuality"

const completeDraft: SkillDraft = {
  title: "Summarize meeting notes",
  description:
    "Turns raw meeting notes into a short summary with decisions and owners.",
  content: [
    "You are an assistant that summarizes meetings about {topic}.",
    "",
    "Steps:",
    "1. Read the notes.",
    "2. List decisions and action items.",
    "",
    "Output: a bulleted summary under 100 words.",
    "",
    "Example input: 'Bob will ship the release on Friday.'",
  ].join("\n"),
  categoryId: "1",
}

function statusOf(draft: SkillDraft): Record<QualityCheckId, boolean> {
  return Object.fromEntries(
    checkSkillQuality(draft).map((check) => [check.id, check.passed])
  ) as Record<QualityCheckId, boolean>
}

describe("checkSkillQuality", () => {
  it("passes every check for a complete skill", () => {
    const checks = checkSkillQuality(completeDraft)

    expect(checks.every((check) => check.passed)).toBe(true)
    expect(openRecommendations(checks)).toEqual([])
    expect(checks.find((check) => check.id === "variables")?.hint).toBe(
      "Variables found: topic."
    )
  })

  it("separates required fields from recommendations and optional tips", () => {
    const levels = Object.fromEntries(
      checkSkillQuality(completeDraft).map((check) => [check.id, check.level])
    )

    expect(levels).toEqual({
      title: "required",
      description: "required",
      content: "required",
      category: "required",
      "specific-title": "recommended",
      "clear-description": "recommended",
      instructions: "recommended",
      "expected-output": "recommended",
      examples: "recommended",
      variables: "optional",
    })
  })

  it("fails required and recommended checks for an empty draft", () => {
    const checks = checkSkillQuality({
      title: "",
      description: "",
      content: "",
      categoryId: "",
    })

    expect(checks.filter((check) => check.passed)).toEqual([])
    expect(openRecommendations(checks).map((check) => check.id)).toEqual([
      "specific-title",
      "clear-description",
      "instructions",
      "expected-output",
      "examples",
    ])
  })

  it("meets the required fields but flags a thin skill", () => {
    const status = statusOf({
      title: "Draft an email",
      description: "Writes polite emails",
      content: "You write emails.",
      categoryId: "1",
    })

    expect(status).toMatchObject({
      title: true,
      description: true,
      content: true,
      category: true,
      "specific-title": true,
      "clear-description": false,
      instructions: false,
      "expected-output": false,
      examples: false,
      variables: false,
    })
  })

  it("gives an actionable hint for every open check", () => {
    const checks = checkSkillQuality({
      title: "Test",
      description: "Test",
      content: "x",
      categoryId: "",
    })

    for (const check of checks.filter((c) => !c.passed)) {
      expect(check.hint.length).toBeGreaterThan(10)
    }
  })

  it("treats whitespace-only fields as missing", () => {
    const status = statusOf({
      title: "   ",
      description: "\n\t",
      content: "  \n ",
      categoryId: "1",
    })

    expect(status.title).toBe(false)
    expect(status.description).toBe(false)
    expect(status.content).toBe(false)
  })

  it("flags titles over the API limit as a required problem", () => {
    expect(statusOf({ ...completeDraft, title: "a".repeat(101) }).title).toBe(
      false
    )
    expect(statusOf({ ...completeDraft, title: "a".repeat(100) }).title).toBe(
      true
    )
  })

  it.each([
    "Test",
    "test 2",
    "Untitled!",
    "  NEW SKILL  ",
    "12345678",
    "!!!!!!",
    "Abc",
  ])("treats %j as a placeholder title", (title) => {
    expect(statusOf({ ...completeDraft, title })["specific-title"]).toBe(false)
  })

  it.each(["Testing checklist for APIs", "会议纪要总结助手", "Résumé review"])(
    "accepts %j as a specific title",
    (title) => {
      expect(statusOf({ ...completeDraft, title })["specific-title"]).toBe(true)
    }
  )

  it("does not accept a description that only repeats the title", () => {
    const title = "Summarize meeting notes for the whole team"

    expect(
      statusOf({ ...completeDraft, title, description: title.toUpperCase() })[
        "clear-description"
      ]
    ).toBe(false)
  })

  it("counts step-by-step lists as instructions even when short", () => {
    const status = statusOf({
      ...completeDraft,
      content: "- Read it\n- Fix typos",
    })

    expect(status.instructions).toBe(true)
  })

  it("does not count a single list line as steps", () => {
    expect(
      statusOf({ ...completeDraft, content: "- Read it" }).instructions
    ).toBe(false)
  })

  it("recognises examples given with e.g. or an Input: line", () => {
    expect(
      statusOf({ ...completeDraft, content: "Rewrite text, e.g. a memo" })
        .examples
    ).toBe(true)
    expect(
      statusOf({ ...completeDraft, content: "## Input: hello" }).examples
    ).toBe(true)
  })

  it("matches keywords as whole words only", () => {
    // "formation" and "counterexample" must not count as format/example
    const status = statusOf({
      ...completeDraft,
      content: "Explain the formation with a counterexample.",
    })

    expect(status["expected-output"]).toBe(false)
    expect(status.examples).toBe(false)
  })

  it("never lets optional checks become open recommendations", () => {
    const checks = checkSkillQuality({ ...completeDraft, content: "x" })

    expect(
      openRecommendations(checks).some((check) => check.level === "optional")
    ).toBe(false)
  })

  it("handles very long content", () => {
    const content = `${"Write a reply. ".repeat(20_000)}Output: text. Example: hi {name}`

    expect(
      checkSkillQuality({ ...completeDraft, content }).every(
        (check) => check.passed
      )
    ).toBe(true)
  })
})

describe("findVariables", () => {
  it("finds single and double brace placeholders once each, in order", () => {
    expect(
      findVariables(
        "Hi {name}, about {{ topic }} and {name} in {tone-of_voice}"
      )
    ).toEqual(["name", "topic", "tone-of_voice"])
  })

  it("ignores JSON, code blocks, and empty braces", () => {
    expect(
      findVariables(
        'Return {"score": 1} or function () { return x } or {} {1x}'
      )
    ).toEqual([])
  })

  it("returns nothing for content without placeholders", () => {
    expect(findVariables("Plain text with no variables")).toEqual([])
  })
})
