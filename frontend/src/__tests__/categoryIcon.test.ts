import { ChefHat, Code, FolderOpen, GraduationCap } from "lucide-react"
import { categoryIcon } from "@/lib/categoryIcon"

describe("categoryIcon", () => {
  it("picks an icon from a word in the category name", () => {
    expect(categoryIcon("Cooking & Recipes")).toBe(ChefHat)
    expect(categoryIcon("Coding & Technology")).toBe(Code)
    expect(categoryIcon("Studying & Education")).toBe(GraduationCap)
  })

  it("ignores letter case", () => {
    expect(categoryIcon("cooking")).toBe(ChefHat)
  })

  it("falls back to a folder for a name it doesn't know", () => {
    expect(categoryIcon("Gardening")).toBe(FolderOpen)
  })
})
