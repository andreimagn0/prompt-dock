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
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let active = true
    getSkill(originalId)
      .then((original) => {
        if (active) setTitle(original.title)
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    return () => {
      active = false
    }
  }, [originalId])

  return (
    <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
      <GitForkIcon className="size-4" aria-hidden="true" />
      Forked from{" "}
      {failed ? (
        <span className="font-medium text-foreground">the original skill</span>
      ) : (
        <Link
          href={`/skills/${originalId}`}
          className="font-medium text-foreground underline-offset-4 hover:underline"
        >
          {title ?? "the original skill"}
        </Link>
      )}
    </p>
  )
}
