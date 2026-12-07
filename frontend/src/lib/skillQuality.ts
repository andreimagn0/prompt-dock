// Quality checklist for the skill form. Every check is a plain rule on the
// text the creator typed, so the result can always be explained in one line.
// Nothing here is stored or sent to the API: the checklist is advice, and only
// the "required" checks (which mirror the API's own validation) block saving.

export const TITLE_MAX_LENGTH = 100

// Shorter than these reads as a placeholder rather than a real title/description
const TITLE_MIN_LENGTH = 5
const DESCRIPTION_MIN_LENGTH = 30
// Enough content to explain a task, when it isn't broken into steps
const INSTRUCTIONS_MIN_LENGTH = 80

// Compared after lowercasing and stripping digits and punctuation,
// so "Test 2" and "Untitled!" count too
const PLACEHOLDER_TITLES = new Set([
  "asdf",
  "draft",
  "example",
  "my prompt",
  "my skill",
  "new prompt",
  "new skill",
  "prompt",
  "sample",
  "skill",
  "tbd",
  "temp",
  "test",
  "testing",
  "todo",
  "untitled",
])

// Two or more lines starting with "-", "*", "•", "1." or "1)"
const LIST_LINE = /^\s*(?:[-*•]|\d+[.)])\s+\S/gm
const OUTPUT_WORDS =
  /\b(?:outputs?|format(?:ted)?|respond|response|reply|returns?|results?|deliverables?)\b/i
const EXAMPLE_WORDS =
  /\b(?:examples?|for instance|sample (?:inputs?|outputs?))\b|\be\.g\.|^\s*(?:#+\s*)?input\s*:/im
// {{name}} or {name}; names start with a letter or underscore, so JSON like
// {"a": 1} and code blocks like { return x } are not variables
const VARIABLE = /\{\{\s*([A-Za-z_][\w-]*)\s*\}\}|\{\s*([A-Za-z_][\w-]*)\s*\}/g

export type QualityLevel = "required" | "recommended" | "optional"

export type QualityCheckId =
  | "title"
  | "description"
  | "content"
  | "category"
  | "specific-title"
  | "clear-description"
  | "instructions"
  | "expected-output"
  | "examples"
  | "variables"

export type QualityCheck = {
  id: QualityCheckId
  level: QualityLevel
  label: string
  passed: boolean
  // What to do when the check isn't met, or what was found when it is
  hint: string
}

export type SkillDraft = {
  title: string
  description: string
  content: string
  categoryId: string
}

function isPlaceholderTitle(title: string): boolean {
  const bare = title
    .toLowerCase()
    .replace(/[\d\p{P}\p{S}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
  return bare === "" || PLACEHOLDER_TITLES.has(bare)
}

// Distinct variable names in the order they first appear
export function findVariables(content: string): string[] {
  const names = new Set<string>()
  for (const match of content.matchAll(VARIABLE)) {
    names.add(match[1] ?? match[2])
  }
  return [...names]
}

export function checkSkillQuality(draft: SkillDraft): QualityCheck[] {
  const title = draft.title.trim()
  const description = draft.description.trim()
  const content = draft.content.trim()
  const variables = findVariables(content)
  const listLines = content.match(LIST_LINE)?.length ?? 0

  return [
    {
      id: "title",
      level: "required",
      label: "Title",
      passed: title.length > 0 && title.length <= TITLE_MAX_LENGTH,
      hint: `Give the skill a name of up to ${TITLE_MAX_LENGTH} characters.`,
    },
    {
      id: "description",
      level: "required",
      label: "Description",
      passed: description.length > 0,
      hint: "Summarize what the skill does.",
    },
    {
      id: "content",
      level: "required",
      label: "Content",
      passed: content.length > 0,
      hint: "Add the prompt or instructions people will use.",
    },
    {
      id: "category",
      level: "required",
      label: "Category",
      passed: draft.categoryId !== "",
      hint: "Pick the category the skill belongs in.",
    },
    {
      id: "specific-title",
      level: "recommended",
      label: "Specific title",
      passed:
        title.length >= TITLE_MIN_LENGTH &&
        /\p{L}/u.test(title) &&
        !isPlaceholderTitle(title),
      hint: 'Say what the skill does, like "Summarize meeting notes". Avoid placeholders such as "Test" or "Untitled".',
    },
    {
      id: "clear-description",
      level: "recommended",
      label: "Clear description",
      passed:
        description.length >= DESCRIPTION_MIN_LENGTH &&
        description.toLowerCase() !== title.toLowerCase(),
      hint: `Explain what the skill does and when to use it in a sentence or two (${DESCRIPTION_MIN_LENGTH}+ characters, different from the title).`,
    },
    {
      id: "instructions",
      level: "recommended",
      label: "Instructions",
      passed: content.length >= INSTRUCTIONS_MIN_LENGTH || listLines >= 2,
      hint: `Explain the task in enough detail to follow (${INSTRUCTIONS_MIN_LENGTH}+ characters), or break it into steps.`,
    },
    {
      id: "expected-output",
      level: "recommended",
      label: "Expected output",
      passed: OUTPUT_WORDS.test(content),
      hint: 'Describe the result, like "Output: a bulleted summary under 100 words". Mention the output, format, or response.',
    },
    {
      id: "examples",
      level: "recommended",
      label: "Examples",
      passed: EXAMPLE_WORDS.test(content),
      hint: 'Show a sample input or result, introduced with "Example" or "Input:".',
    },
    {
      id: "variables",
      level: "optional",
      label: "Variables",
      passed: variables.length > 0,
      hint:
        variables.length > 0
          ? `Variables found: ${variables.join(", ")}.`
          : "If people need to fill in details, add placeholders like {topic} or {tone}.",
    },
  ]
}

// Recommendations still open; optional checks never need acknowledging
export function openRecommendations(checks: QualityCheck[]): QualityCheck[] {
  return checks.filter(
    (check) => check.level === "recommended" && !check.passed
  )
}
