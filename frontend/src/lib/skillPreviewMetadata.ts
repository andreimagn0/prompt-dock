import type { Metadata } from "next"

type PublicSkillPreview = {
  title?: string
  description?: string
  category_id?: number
  is_public?: boolean
  author?: { username?: string }
}

export const privateSkillMetadata: Metadata = {
  title: "Skill | Prompt-Dock",
  description: "Explore AI skills on Prompt-Dock.",
  robots: { index: false, follow: false },
}

export async function getSkillPreviewMetadata(
  id: number,
  apiBase = process.env.NEXT_PUBLIC_API_URL,
  fetcher?: typeof fetch,
): Promise<Metadata> {
  if (!apiBase) return privateSkillMetadata
  const request = fetcher ?? globalThis.fetch
  if (!request) return privateSkillMetadata

  try {
    const response = await request(`${apiBase.replace(/\/$/, "")}/skills/${id}`, {
      next: { revalidate: 60 },
    })
    if (!response.ok) return privateSkillMetadata

    const skill = (await response.json()) as PublicSkillPreview
    if (skill.is_public !== true || !skill.title || !skill.description) {
      return privateSkillMetadata
    }

    const author = skill.author?.username ? ` by @${skill.author.username}` : ""
    let category = skill.category_id ? `Category #${skill.category_id}` : "AI skill"
    if (skill.category_id) {
      try {
        const categoryResponse = await request(`${apiBase.replace(/\/$/, "")}/categories/${skill.category_id}`, { next: { revalidate: 60 } })
        if (categoryResponse.ok) {
          const categoryData = (await categoryResponse.json()) as { name?: string }
          if (categoryData.name) category = categoryData.name
        }
      } catch {
        // Keep the category ID fallback when its public name is unavailable.
      }
    }
    const description = `${skill.description} · ${category}${author}`
    const title = `${skill.title} | Prompt-Dock`
    const url = `/skills/${id}`

    return {
      title,
      description,
      alternates: { canonical: url },
      openGraph: {
        type: "article",
        title,
        description,
        url,
        siteName: "Prompt-Dock",
      },
      twitter: { card: "summary", title, description },
    }
  } catch {
    return privateSkillMetadata
  }
}
