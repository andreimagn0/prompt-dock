import Link from "next/link"
import { StarIcon } from "lucide-react"
import type { Skill } from "@/api/skills"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { categoryColor } from "@/lib/categoryColor"
import { cn } from "@/lib/utils"

type Props = {
  skill: Skill
  categoryName?: string
  from?: string // the page this card is on, so the skill page can link back
}

// The title link stretches over the whole card (after:inset-0), so the card is
// clickable but keyboard and screen reader users get one short link: the title.
// Any future buttons on the card need `relative z-10` to sit above it.
export function SkillCard({ skill, categoryName, from }: Props) {
  const color = categoryColor(skill.category_id, categoryName)

  return (
    <Card className={cn("relative h-full pt-0 ring-[1.5px] transition-[transform,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:shadow-[0_14px_28px_-14px_rgb(34_38_58/0.3)] motion-reduce:transition-none motion-reduce:hover:translate-y-0 has-[a:focus-visible]:ring-3 has-[a:focus-visible]:ring-ring", color.ring)}>
      <div
        data-slot="category-band"
        className={cn("px-(--card-spacing) py-2.5 text-xs font-bold", color.bg)}
      >
        {categoryName ?? `Category #${skill.category_id}`}
      </div>
      <CardHeader>
        <CardTitle>
          <h2 className="break-words">
            <Link
              href={from ? `/skills/${skill.id}?from=${encodeURIComponent(from)}` : `/skills/${skill.id}`}
              className="outline-none after:absolute after:inset-0"
            >
              {skill.title}
            </Link>
          </h2>
        </CardTitle>
        <CardDescription className="line-clamp-3">
          {skill.description}
        </CardDescription>
      </CardHeader>
      <CardContent className="mt-auto flex-row items-center justify-between gap-2 text-sm text-muted-foreground">
        <p className="truncate font-semibold text-foreground">by @{skill.author.username}</p>
        <span className="flex shrink-0 items-center gap-1">
          <StarIcon className={cn("size-4", skill.average_rating !== null && "fill-[#f5b301] text-[#f5b301]")} aria-hidden="true" />
          {skill.average_rating === null ? (
            "No ratings yet"
          ) : (
            <span>
              <span className="sr-only">Average rating: </span>
              {skill.average_rating.toFixed(1)}
              <span className="sr-only"> out of 5</span>
            </span>
          )}
        </span>
      </CardContent>
    </Card>
  )
}
