import {
  Briefcase,
  ChefHat,
  Code,
  FolderOpen,
  Gamepad2,
  GraduationCap,
  type LucideIcon,
  Palette,
  PenLine,
  Search,
  Sprout,
  Wallet,
} from "lucide-react"

// Picks an icon from the first matching word in a category's name.
// Categories have no icon field, so a new category falls back to a folder.
const ICONS: [string, LucideIcon][] = [
  ["study", GraduationCap],
  ["coding", Code],
  ["writing", PenLine],
  ["work", Briefcase],
  ["creative", Palette],
  ["cooking", ChefHat],
  ["personal", Sprout],
  ["research", Search],
  ["finance", Wallet],
  ["entertainment", Gamepad2],
]

export function categoryIcon(name: string): LucideIcon {
  const lower = name.toLowerCase()
  return ICONS.find(([word]) => lower.includes(word))?.[1] ?? FolderOpen
}
