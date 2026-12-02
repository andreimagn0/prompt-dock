"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { GitForkIcon } from "lucide-react"
import { getSkill } from "@/api/skills"

type Props = { originalId: number }

// Shown on a fork: links back to the skill it was copied from. Keeps a
// generic label if the original can't be loaded (e.g. it's now private).
export function ForkedFrom({ originalId }: Props) {
  const [title, setTitle] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    getSkill(originalId)
      .then((original) => {
        if (active) setTitle(original.title)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [originalId])

  return (
    <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
      <GitForkIcon className="size-4" aria-hidden="true" />
      Forked from{" "}
      <Link
        href={`/skills/${originalId}`}
        className="font-medium text-foreground underline-offset-4 hover:underline"
      >
        {title ?? "the original skill"}
      </Link>
    </p>
  )
}
