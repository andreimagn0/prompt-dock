"use client"

import { useState } from "react"
import { toast } from "sonner"
import {
  CopyIcon,
  GitForkIcon,
  HeartIcon,
  Share2Icon,
  StarIcon,
} from "lucide-react"
import type { Skill } from "@/api/skills"
import { Button } from "@/components/ui/button"

type Props = { skill: Skill; isOwner: boolean; loggedIn: boolean }

export function SkillActionBar({ skill, isOwner, loggedIn }: Props) {
  const [pending, setPending] = useState(false)

  async function copy(value: string, success: string) {
    if (pending) return
    setPending(true)
    try {
      await navigator.clipboard.writeText(value)
      toast.success(success)
    } catch {
      toast.error("Couldn't copy. Please copy it manually.")
    } finally {
      setPending(false)
    }
  }

  async function share() {
    const url = `${window.location.origin}/skills/${skill.id}`
    if (navigator.share) {
      try {
        await navigator.share({
          title: skill.title,
          text: skill.description,
          url,
        })
      } catch (error) {
        if (error instanceof Error && error.name !== "AbortError")
          toast.error("Couldn't share this skill.")
      }
      return
    }
    await copy(url, "Link copied")
  }

  return (
    <nav
      aria-label="Skill actions"
      className="flex flex-wrap gap-2 rounded-xl border bg-card p-3"
    >
      <Button
        type="button"
        variant="outline"
        onClick={() => void copy(skill.content, "Skill copied")}
        disabled={pending}
      >
        <CopyIcon aria-hidden="true" /> Copy
      </Button>
      <Button
        type="button"
        variant="outline"
        onClick={() => void share()}
        disabled={pending}
      >
        <Share2Icon aria-hidden="true" /> Share
      </Button>
      {loggedIn && (
        <>
          <a
            className="inline-flex h-9 items-center justify-center gap-2 rounded-md border px-3 text-sm font-medium hover:bg-accent"
            href="#save-skill"
          >
            <HeartIcon aria-hidden="true" className="size-4" /> Save
          </a>
          <a
            className="inline-flex h-9 items-center justify-center gap-2 rounded-md border px-3 text-sm font-medium hover:bg-accent"
            href="#fork-skill"
          >
            <GitForkIcon aria-hidden="true" className="size-4" /> Fork
          </a>
          {!isOwner && (
            <a
              className="inline-flex h-9 items-center justify-center gap-2 rounded-md border px-3 text-sm font-medium hover:bg-accent"
              href="#rate-skill"
            >
              <StarIcon aria-hidden="true" className="size-4" /> Rate
            </a>
          )}
        </>
      )}
      {isOwner && (
        <a
          className="inline-flex h-9 items-center justify-center rounded-md border px-3 text-sm font-medium hover:bg-accent"
          href="#skill-versions"
        >
          View versions
        </a>
      )}
    </nav>
  )
}
