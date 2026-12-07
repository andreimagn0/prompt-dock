// Recently viewed skills live in this browser's localStorage, one list per
// user, so another account on the same browser never sees them. Only skill
// ids are stored: the welcome hub loads each skill again, so titles stay
// current and deleted or now-private skills drop out.

export const RECENTLY_VIEWED_LIMIT = 12

function storageKey(userId: number) {
  return `prompt-dock:recently-viewed:${userId}`
}

function isSkillId(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0
}

// Most recent first. Anything unreadable counts as an empty history.
export function getRecentlyViewed(userId: number): number[] {
  try {
    const parsed: unknown = JSON.parse(
      localStorage.getItem(storageKey(userId)) ?? "[]"
    )
    return Array.isArray(parsed) ? parsed.filter(isSkillId) : []
  } catch {
    return []
  }
}

function save(userId: number, ids: number[]) {
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(ids))
  } catch {
    // Storage full or blocked (e.g. private mode): history is optional
  }
}

// Move the skill to the front, without duplicates, and keep the newest few
export function recordSkillView(userId: number, skillId: number) {
  const ids = getRecentlyViewed(userId).filter((id) => id !== skillId)
  save(userId, [skillId, ...ids].slice(0, RECENTLY_VIEWED_LIMIT))
}

// Drop skills that no longer exist or that the user can no longer see
export function forgetSkillViews(userId: number, skillIds: number[]) {
  if (skillIds.length === 0) return
  const gone = new Set(skillIds)
  save(
    userId,
    getRecentlyViewed(userId).filter((id) => !gone.has(id))
  )
}
