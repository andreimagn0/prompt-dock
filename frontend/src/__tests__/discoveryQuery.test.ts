import {
  discoveryQueryString,
  parseDiscoveryQuery,
  tagHref,
  type DiscoveryQuery,
} from "@/lib/discoveryQuery"
import { addTags, normalizeTag, sameTags, tagError } from "@/lib/tags"

const DEFAULT: DiscoveryQuery = {
  search: "",
  categoryId: undefined,
  tags: [],
  sort: "newest",
  page: 1,
}

function parse(search: string) {
  return parseDiscoveryQuery(new URLSearchParams(search))
}

describe("parseDiscoveryQuery", () => {
  it("uses the defaults for an empty URL", () => {
    expect(parse("")).toEqual(DEFAULT)
  })

  it("reads every part of the query", () => {
    expect(
      parse("?search=email&category_id=2&tag=ai&tag=tone&sort=rating&page=3")
    ).toEqual({
      search: "email",
      categoryId: 2,
      tags: ["ai", "tone"],
      sort: "rating",
      page: 3,
    })
  })

  it.each([
    ["sort=bogus", { sort: "newest" }],
    ["sort=trending", { sort: "newest" }],
    ["page=0", { page: 1 }],
    ["page=-2", { page: 1 }],
    ["page=2.5", { page: 1 }],
    ["page=abc", { page: 1 }],
    ["category_id=0", { categoryId: undefined }],
    ["category_id=writing", { categoryId: undefined }],
  ])("falls back to the default for %s", (search, expected) => {
    expect(parse(search)).toEqual({ ...DEFAULT, ...expected })
  })

  it("normalizes tags and drops invalid or repeated ones", () => {
    expect(
      parse("?tag=Code%20Review&tag=c%2B%2B&tag=code-review&tag=AI").tags
    ).toEqual(["code-review", "ai"])
  })

  it("keeps at most ten tags", () => {
    const tags = Array.from({ length: 12 }, (_, n) => `tag=t${n}`).join("&")

    expect(parse(tags).tags).toHaveLength(10)
  })
})

describe("discoveryQueryString", () => {
  it("is empty for the default view", () => {
    expect(discoveryQueryString(DEFAULT)).toBe("")
  })

  it("writes set values in a fixed order and skips defaults", () => {
    expect(
      discoveryQueryString({
        search: "write email",
        categoryId: 4,
        tags: ["ai", "tone"],
        sort: "popular",
        page: 2,
      })
    ).toBe(
      "?search=write+email&category_id=4&tag=ai&tag=tone&sort=popular&page=2"
    )
  })

  it("round-trips through parseDiscoveryQuery", () => {
    const query: DiscoveryQuery = {
      search: "café & more",
      categoryId: 9,
      tags: ["x", "y-z"],
      sort: "updated",
      page: 5,
    }

    expect(parse(discoveryQueryString(query))).toEqual(query)
  })

  it("links to one tag", () => {
    expect(tagHref("code-review")).toBe("/discover?tag=code-review")
  })
})

describe("tag helpers", () => {
  it("normalizes like the backend", () => {
    expect(normalizeTag("  Code Review ")).toBe("code-review")
    expect(normalizeTag("snake_case")).toBe("snake-case")
  })

  it("explains invalid tags", () => {
    expect(tagError("")).toBe("Tags cannot be empty.")
    expect(tagError("x".repeat(31))).toBe(
      "Tags must be 30 characters or fewer."
    )
    expect(tagError("a--b")).toMatch(/single hyphens/)
    expect(tagError("ok-tag")).toBeNull()
  })

  it("adds comma-separated tags and ignores empty parts", () => {
    expect(addTags(["ai"], " Email, ,AI ,tone")).toEqual({
      tags: ["ai", "email", "tone"],
    })
  })

  it("adds nothing when one of the tags is invalid", () => {
    const result = addTags(["ai"], "good, bad!")

    expect(result.tags).toEqual(["ai"])
    expect(result.error).toMatch(/^“bad!”: Tags can only use/)
  })

  it("compares tag lists without caring about order", () => {
    expect(sameTags(["a", "b"], ["b", "a"])).toBe(true)
    expect(sameTags(["a"], ["a", "b"])).toBe(false)
    expect(sameTags(["a", "c"], ["a", "b"])).toBe(false)
  })
})
