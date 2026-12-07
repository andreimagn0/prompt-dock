export type BackLink = { href: string; label: string }

const ALL_SKILLS: BackLink = { href: "/", label: "All skills" }

// Pages a skill can be opened from. Only these exact shapes are accepted, so a
// crafted ?from= can never send someone to another site.
const PAGES: [RegExp, string][] = [
  [/^\/profile$/, "Your profile"],
  [/^\/users\/\d+$/, "Profile"],
  [/^\/collections\/\d+$/, "Collection"],
  [/^\/categories\/\d+$/, "Category"],
]

export function backLinkFor(from?: string | null): BackLink {
  if (!from) return ALL_SKILLS
  const match = PAGES.find(([pattern]) => pattern.test(from))
  return match ? { href: from, label: match[1] } : ALL_SKILLS
}
