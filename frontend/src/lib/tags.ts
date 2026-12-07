// Same rules as the backend (src/app/schemas/tag.py), so most mistakes are
// caught before the form is sent.

export const MAX_TAGS = 10
export const TAG_MAX_LENGTH = 30

const TAG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

// " Code Review " -> "code-review"
export function normalizeTag(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, "-")
}

// Why a normalized tag is not allowed, or null if it is fine
export function tagError(tag: string): string | null {
  if (!tag) return "Tags cannot be empty."
  if (tag.length > TAG_MAX_LENGTH)
    return `Tags must be ${TAG_MAX_LENGTH} characters or fewer.`
  if (!TAG_PATTERN.test(tag))
    return "Tags can only use letters, numbers, and single hyphens between words."
  return null
}

export function isValidTag(tag: string): boolean {
  return tagError(tag) === null
}

// Add comma-separated tags typed by the user to the current list. Repeats
// are skipped. Returns an error instead if any of them would be rejected.
export function addTags(
  current: string[],
  input: string
): { tags: string[]; error?: string } {
  const tags = [...current]

  for (const part of input.split(",")) {
    if (!part.trim()) continue
    const tag = normalizeTag(part)
    const error = tagError(tag)
    if (error) return { tags: current, error: `“${part.trim()}”: ${error}` }
    if (!tags.includes(tag)) tags.push(tag)
  }

  if (tags.length > MAX_TAGS)
    return { tags: current, error: `Add up to ${MAX_TAGS} tags.` }
  return { tags }
}

// True if both lists hold the same tags, in any order
export function sameTags(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false
  const sorted = [...b].sort()
  return [...a].sort().every((tag, i) => tag === sorted[i])
}
