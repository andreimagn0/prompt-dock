// What counts as a fill-in-the-blank variable in a prompt: {name} or
// {{name}}. Names start with a letter or underscore, so JSON like {"a": 1}
// and code like { return x } are not variables. Shared by the skill page
// (which highlights them) and the quality checklist (which looks for them).
const VARIABLE_SOURCE =
  String.raw`\{\{\s*[A-Za-z_][\w-]*\s*\}\}|\{\s*[A-Za-z_][\w-]*\s*\}`

// Splits text into alternating plain text and variables: odd indexes are variables
export function splitVariables(text: string): string[] {
  return text.split(new RegExp(`(${VARIABLE_SOURCE})`, "g"))
}

// Distinct variable names in the order they first appear
export function findVariables(content: string): string[] {
  const names = new Set<string>()
  for (const [match] of content.matchAll(new RegExp(VARIABLE_SOURCE, "g"))) {
    names.add(match.replace(/[{}\s]/g, ""))
  }
  return [...names]
}

export function applyPromptVariables(content: string, values: Record<string, string>): string {
  return content.replace(new RegExp(VARIABLE_SOURCE, "g"), (token) => {
    const name = token.replace(/[{}\s]/g, "")
    return values[name] ?? token
  })
}
