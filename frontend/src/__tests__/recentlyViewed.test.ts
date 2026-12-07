import {
  RECENTLY_VIEWED_LIMIT,
  forgetSkillViews,
  getRecentlyViewed,
  recordSkillView,
} from "@/lib/recentlyViewed"

describe("recently viewed history", () => {
  it("keeps the newest view first without duplicates", () => {
    recordSkillView(1, 5)
    recordSkillView(1, 6)
    recordSkillView(1, 5)

    expect(getRecentlyViewed(1)).toEqual([5, 6])
  })

  it("keeps a separate history for each user", () => {
    recordSkillView(1, 5)
    recordSkillView(2, 9)

    expect(getRecentlyViewed(1)).toEqual([5])
    expect(getRecentlyViewed(2)).toEqual([9])
  })

  it("keeps only the most recent views", () => {
    for (let id = 1; id <= RECENTLY_VIEWED_LIMIT + 3; id++)
      recordSkillView(1, id)

    const ids = getRecentlyViewed(1)
    expect(ids).toHaveLength(RECENTLY_VIEWED_LIMIT)
    expect(ids[0]).toBe(RECENTLY_VIEWED_LIMIT + 3)
  })

  it("forgets skills that are gone", () => {
    recordSkillView(1, 5)
    recordSkillView(1, 6)
    recordSkillView(1, 7)

    forgetSkillViews(1, [6])

    expect(getRecentlyViewed(1)).toEqual([7, 5])
  })

  it("treats unreadable or tampered storage as empty", () => {
    localStorage.setItem("prompt-dock:recently-viewed:1", "not json")
    expect(getRecentlyViewed(1)).toEqual([])

    localStorage.setItem(
      "prompt-dock:recently-viewed:1",
      JSON.stringify([3, "4", -1, 2.5, null, 8])
    )
    expect(getRecentlyViewed(1)).toEqual([3, 8])
  })

  it("does not throw when storage is unavailable", () => {
    const setItem = jest
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new Error("QuotaExceededError")
      })

    expect(() => recordSkillView(1, 5)).not.toThrow()
    setItem.mockRestore()
  })
})
