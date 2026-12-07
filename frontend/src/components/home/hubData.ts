import { isNotFoundError } from "@/api/api"
import { getSkill, getSkills, type Skill } from "@/api/skills"
import { forgetSkillViews, getRecentlyViewed } from "@/lib/recentlyViewed"

// Cards per section: one row of the skill grid on wide screens
export const SECTION_SIZE = 3

// Load a few more than we show, so a deleted skill, or one already shown in
// another section, doesn't leave a gap
const VIEWED_TO_LOAD = SECTION_SIZE * 2

// Recently viewed skills, most recent first. Skills that are gone or now
// private (404) are dropped from the stored history. Fails only when nothing
// could be loaded for another reason, such as the server being down.
export async function loadRecentlyViewed(userId: number): Promise<Skill[]> {
  const ids = getRecentlyViewed(userId).slice(0, VIEWED_TO_LOAD)
  const results = await Promise.allSettled(ids.map((id) => getSkill(id)))

  const skills: Skill[] = []
  const gone: number[] = []
  let failure: unknown = null

  results.forEach((result, index) => {
    if (result.status === "fulfilled") skills.push(result.value)
    else if (isNotFoundError(result.reason)) gone.push(ids[index])
    else failure ??= result.reason
  })

  forgetSkillViews(userId, gone)
  if (skills.length === 0 && failure !== null) throw failure
  return skills
}

// The category that appears most often, with ties going to the one seen first
// (lists are newest first, so the most recent interest wins)
export function topCategoryId(skills: Skill[]): number | undefined {
  const counts = new Map<number, number>()
  for (const skill of skills) {
    counts.set(skill.category_id, (counts.get(skill.category_id) ?? 0) + 1)
  }

  let best: number | undefined
  for (const [categoryId, count] of counts) {
    if (best === undefined || count > counts.get(best)!) best = categoryId
  }
  return best
}

export type Recommendations = {
  // set when the picks come from the user's most used category
  categoryId: number | undefined
  skills: Skill[]
}

// Enough candidates to fill a section after removing the user's own and saved skills
const CANDIDATES = 20

// First version of recommendations, until featured and trending sections
// exist: newest public skills in the user's most used category, skipping
// their own and already saved skills. Falls back to the newest public skills.
export async function loadRecommendations(
  userId: number,
  categoryId: number | undefined,
  savedSkillIds: number[]
): Promise<Recommendations> {
  const saved = new Set(savedSkillIds)
  const fresh = (skills: Skill[]) =>
    skills
      .filter((skill) => skill.user_id !== userId && !saved.has(skill.id))
      .slice(0, SECTION_SIZE)

  if (categoryId !== undefined) {
    const inCategory = await getSkills({
      category_id: categoryId,
      sort: "newest",
      limit: CANDIDATES,
    })
    const picks = fresh(inCategory.data)
    if (picks.length > 0) return { categoryId, skills: picks }
  }

  const newest = await getSkills({ sort: "newest", limit: CANDIDATES })
  return { categoryId: undefined, skills: fresh(newest.data) }
}
