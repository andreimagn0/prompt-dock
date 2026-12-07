import { backLinkFor } from "@/lib/backLink"

describe("backLinkFor", () => {
  it("goes back to the page the skill was opened from", () => {
    expect(backLinkFor("/profile")).toEqual({ href: "/profile", label: "Your profile" })
    expect(backLinkFor("/users/2")).toEqual({ href: "/users/2", label: "Profile" })
    expect(backLinkFor("/collections/4")).toEqual({ href: "/collections/4", label: "Collection" })
    expect(backLinkFor("/categories/3")).toEqual({ href: "/categories/3", label: "Category" })
  })

  it("falls back to all skills without a known page", () => {
    for (const from of [undefined, null, "", "/somewhere", "//evil.example", "https://evil.example", "/users/2/../../x"]) {
      expect(backLinkFor(from)).toEqual({ href: "/discover", label: "All skills" })
    }
  })
})
