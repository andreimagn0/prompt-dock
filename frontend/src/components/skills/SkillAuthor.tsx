import Link from "next/link"
import type { Skill } from "@/api/skills"

type Props = { author: Skill["author"] }

export function SkillAuthor({ author }: Props) {
  return (
    <p className="text-sm text-muted-foreground">
      By{" "}
      <Link
        href={`/users/${author.id}`}
        className="font-medium text-foreground underline-offset-4 hover:underline"
      >
        @{author.username}
      </Link>
    </p>
  )
}
