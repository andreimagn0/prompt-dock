import Link from "next/link"
import { StarIcon } from "lucide-react"
import type { Skill } from "@/api/skills"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

type Props = {
  skill: Skill
  categoryName?: string
  // h3 when the card sits under a section heading, like on the welcome hub
  headingLevel?: "h2" | "h3"
}

// The title link stretches over the whole card (after:inset-0), so the card is
// clickable but keyboard and screen reader users get one short link: the title.
// Any future buttons on the card need `relative z-10` to sit above it.
export function SkillCard({
  skill,
  categoryName,
  headingLevel: Heading = "h2",
}: Props) {
  return (
    <Card className="relative h-full transition-colors hover:bg-muted/50 has-[a:focus-visible]:ring-3 has-[a:focus-visible]:ring-ring/50">
      <CardHeader>
        <CardTitle>
          <Heading>
            <Link
              href={`/skills/${skill.id}`}
              className="outline-none after:absolute after:inset-0"
            >
              {skill.title}
            </Link>
          </Heading>
        </CardTitle>
        <CardDescription className="line-clamp-3">
          {skill.description}
        </CardDescription>
        <p className="text-sm text-muted-foreground">
          by @{skill.author.username}
        </p>
      </CardHeader>
      <CardContent className="mt-auto flex-row flex-wrap items-center gap-2">
        <Badge variant="secondary">
          {categoryName ?? `Category #${skill.category_id}`}
        </Badge>
        {!skill.is_public && <Badge variant="outline">Private</Badge>}
        <span className="flex items-center gap-1 text-sm text-muted-foreground">
          <StarIcon className="size-4" aria-hidden="true" />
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
