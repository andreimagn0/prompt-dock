// Each category gets a pastel colour so people can spot topics at a glance.
// The database has no colour field. Known categories are matched by a word in
// their name, so they keep the same colour in every database; any other
// category gets one from its id.
// Class names are written out in full so Tailwind can find them.
//   bg:      small bands and chips. Pastel with dark text; a deep jewel tone with light text in dark mode.
//   border:  the edge of a coloured surface.
//   ring:    a card's outline.
//   surface: large areas like the skill page header. A darker jewel tone in dark mode.
type CategoryColor = { bg: string; border: string; ring: string; surface: string }

const COLORS: CategoryColor[] = [
  { // peach
    bg: "bg-[#ffe1d6] text-[#22263a] dark:bg-[oklch(0.36_0.08_35)] dark:text-[oklch(0.92_0.056_35)]",
    border: "border-[#ffc9b6] dark:border-[oklch(0.46_0.08_35)]",
    ring: "ring-[#ffc9b6] dark:ring-[oklch(0.46_0.08_35)]",
    surface: "bg-[#ffe1d6] dark:bg-[oklch(0.3_0.068_35)]",
  },
  { // mint
    bg: "bg-[#d9f2e6] text-[#22263a] dark:bg-[oklch(0.36_0.07_160)] dark:text-[oklch(0.92_0.049_160)]",
    border: "border-[#b5e6cf] dark:border-[oklch(0.46_0.07_160)]",
    ring: "ring-[#b5e6cf] dark:ring-[oklch(0.46_0.07_160)]",
    surface: "bg-[#d9f2e6] dark:bg-[oklch(0.3_0.06_160)]",
  },
  { // sky
    bg: "bg-[#dbe9ff] text-[#22263a] dark:bg-[oklch(0.36_0.08_255)] dark:text-[oklch(0.92_0.056_255)]",
    border: "border-[#bcd5ff] dark:border-[oklch(0.46_0.08_255)]",
    ring: "ring-[#bcd5ff] dark:ring-[oklch(0.46_0.08_255)]",
    surface: "bg-[#dbe9ff] dark:bg-[oklch(0.3_0.068_255)]",
  },
  { // butter
    bg: "bg-[#fff1bf] text-[#22263a] dark:bg-[oklch(0.36_0.07_90)] dark:text-[oklch(0.92_0.049_90)]",
    border: "border-[#ffe48a] dark:border-[oklch(0.46_0.07_90)]",
    ring: "ring-[#ffe48a] dark:ring-[oklch(0.46_0.07_90)]",
    surface: "bg-[#fff1bf] dark:bg-[oklch(0.3_0.06_90)]",
  },
  { // rose
    bg: "bg-[#ffdbe6] text-[#22263a] dark:bg-[oklch(0.36_0.075_350)] dark:text-[oklch(0.92_0.052_350)]",
    border: "border-[#ffbfd2] dark:border-[oklch(0.46_0.075_350)]",
    ring: "ring-[#ffbfd2] dark:ring-[oklch(0.46_0.075_350)]",
    surface: "bg-[#ffdbe6] dark:bg-[oklch(0.3_0.064_350)]",
  },
  { // sage
    bg: "bg-[#e3ecd2] text-[#22263a] dark:bg-[oklch(0.36_0.06_130)] dark:text-[oklch(0.92_0.042_130)]",
    border: "border-[#cddcb2] dark:border-[oklch(0.46_0.06_130)]",
    ring: "ring-[#cddcb2] dark:ring-[oklch(0.46_0.06_130)]",
    surface: "bg-[#e3ecd2] dark:bg-[oklch(0.3_0.051_130)]",
  },
  { // sand
    bg: "bg-[#f1e4d3] text-[#22263a] dark:bg-[oklch(0.36_0.055_65)] dark:text-[oklch(0.92_0.038_65)]",
    border: "border-[#e3cfb4] dark:border-[oklch(0.46_0.055_65)]",
    ring: "ring-[#e3cfb4] dark:ring-[oklch(0.46_0.055_65)]",
    surface: "bg-[#f1e4d3] dark:bg-[oklch(0.3_0.047_65)]",
  },
  { // aqua
    bg: "bg-[#d5f0f2] text-[#22263a] dark:bg-[oklch(0.36_0.06_200)] dark:text-[oklch(0.92_0.042_200)]",
    border: "border-[#b3e3e7] dark:border-[oklch(0.46_0.06_200)]",
    ring: "ring-[#b3e3e7] dark:ring-[oklch(0.46_0.06_200)]",
    surface: "bg-[#d5f0f2] dark:bg-[oklch(0.3_0.051_200)]",
  },
  { // lime
    bg: "bg-[#ecf5c8] text-[#22263a] dark:bg-[oklch(0.36_0.07_115)] dark:text-[oklch(0.92_0.049_115)]",
    border: "border-[#dcec9f] dark:border-[oklch(0.46_0.07_115)]",
    ring: "ring-[#dcec9f] dark:ring-[oklch(0.46_0.07_115)]",
    surface: "bg-[#ecf5c8] dark:bg-[oklch(0.3_0.06_115)]",
  },
  { // slate
    bg: "bg-[#e1e7ef] text-[#22263a] dark:bg-[oklch(0.36_0.03_250)] dark:text-[oklch(0.92_0.021_250)]",
    border: "border-[#c9d3e0] dark:border-[oklch(0.46_0.03_250)]",
    ring: "ring-[#c9d3e0] dark:ring-[oklch(0.46_0.03_250)]",
    surface: "bg-[#e1e7ef] dark:bg-[oklch(0.3_0.025_250)]",
  },
]

const NEUTRAL: CategoryColor = {
  bg: "bg-muted text-foreground",
  border: "border-border",
  ring: "ring-border",
  surface: "bg-muted",
}

// Word in the category name -> position in COLORS.
const NAMED: [string, number][] = [
  ["study", 0],
  ["coding", 1],
  ["writing", 2],
  ["work", 3],
  ["creative", 4],
  ["cooking", 5],
  ["personal", 6],
  ["research", 7],
  ["finance", 8],
  ["entertainment", 9],
]

export function categoryColor(
  categoryId: number | null | undefined,
  name?: string | null
): CategoryColor {
  const lower = name?.toLowerCase()
  const named = lower && NAMED.find(([word]) => lower.includes(word))
  if (named) return COLORS[named[1]]

  if (categoryId == null || !Number.isInteger(categoryId)) return NEUTRAL
  const n = COLORS.length
  return COLORS[(((categoryId - 1) % n) + n) % n]
}
