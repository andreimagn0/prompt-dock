import { categoryColor } from "@/lib/categoryColor"

describe("categoryColor", () => {
  it("gives different categories different colours", () => {
    expect(categoryColor(1)).not.toEqual(categoryColor(2))
  })

  it("gives each of the 10 seeded categories its own colour", () => {
    const bgs = new Set(Array.from({ length: 10 }, (_, i) => categoryColor(i + 1).bg))
    expect(bgs.size).toBe(10)
  })

  it("wraps around after the last colour", () => {
    expect(categoryColor(11)).toEqual(categoryColor(1))
  })

  it("matches a known category by name, whatever its id", () => {
    expect(categoryColor(99, "Cooking & Recipes")).toEqual(categoryColor(6))
    expect(categoryColor(1, "Business & Finance")).toEqual(categoryColor(9))
  })

  it("ignores letter case when matching by name", () => {
    expect(categoryColor(99, "cooking")).toEqual(categoryColor(99, "Cooking & Recipes"))
  })

  it("falls back to the id for a name it doesn't know", () => {
    expect(categoryColor(3, "Gardening")).toEqual(categoryColor(3))
  })

  it("gives a missing category the neutral colour", () => {
    expect(categoryColor(undefined)).toEqual(categoryColor(null))
    expect(categoryColor(null)).not.toEqual(categoryColor(1))
  })

  it("gives an id that isn't a whole number the neutral colour", () => {
    for (const id of [NaN, Infinity, 1.5]) {
      expect(categoryColor(id)).toEqual(categoryColor(null))
    }
  })

  it("uses pastel bands with dark text in light mode", () => {
    for (let id = 1; id <= 10; id++) {
      expect(categoryColor(id).bg).toContain("text-[#22263a]")
    }
  })

  it("uses a deep colour with light text for bands in dark mode", () => {
    for (let id = 1; id <= 10; id++) {
      expect(categoryColor(id).bg).toMatch(/dark:bg-\[oklch\(0\.3/)
      expect(categoryColor(id).bg).toMatch(/dark:text-\[oklch\(0\.9/)
    }
  })

  it("has a dark mode tint for large surfaces in every category", () => {
    for (let id = 1; id <= 10; id++) {
      expect(categoryColor(id).surface).toContain("dark:bg-")
    }
  })

  it("has a card outline colour for every category", () => {
    for (let id = 1; id <= 10; id++) {
      expect(categoryColor(id).ring).toContain("ring-")
    }
  })
})
