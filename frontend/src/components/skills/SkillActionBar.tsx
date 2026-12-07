"use client"

import { useState } from "react"
import Link from "next/link"
import { CopyIcon, ExternalLinkIcon, GitForkIcon, HeartIcon, Share2Icon, StarIcon } from "lucide-react"
import type { Skill } from "@/api/skills"
import { Button } from "@/components/ui/button"

export function SkillActionBar({ skill, isOwner }: { skill: Skill; isOwner: boolean }) {
  const [message, setMessage] = useState("")
  const [pending, setPending] = useState(false)

  async function copy(value: string, success: string) {
    if (pending) return
    setPending(true)
    try {
      await navigator.clipboard.writeText(value)
      setMessage(success)
    } catch {
      setMessage("Clipboard access failed. Please copy it manually.")
    } finally {
      setPending(false)
    }
  }

  async function share() {
    const url = window.location.href
    if (navigator.share) {
      try {
        await navigator.share({ title: skill.title, text: skill.description, url })
        setMessage("Skill shared.")
      } catch (error) {
        if (error instanceof Error && error.name !== "AbortError") setMessage("Unable to share this skill.")
      }
      return
    }
    await copy(url, "Link copied.")
  }

  return (
    <nav aria-label="Skill actions" className="flex flex-wrap gap-2 rounded-xl border bg-card p-3">
      <Button type="button" variant="outline" onClick={() => void copy(skill.content, "Skill copied.")} disabled={pending}>
        <CopyIcon aria-hidden="true" /> Copy
      </Button>
      <Button type="button" variant="outline" onClick={() => void copy(skill.content, "Ready to use: skill copied to your clipboard.")} disabled={pending}>
        <ExternalLinkIcon aria-hidden="true" /> Use
      </Button>
      <Button type="button" variant="outline" onClick={() => void share()} disabled={pending}>
        <Share2Icon aria-hidden="true" /> Share
      </Button>
      <a className="inline-flex h-9 items-center justify-center gap-2 rounded-md border px-3 text-sm font-medium hover:bg-accent" href="#save-skill">
        <HeartIcon aria-hidden="true" className="size-4" /> Save
      </a>
      <a className="inline-flex h-9 items-center justify-center gap-2 rounded-md border px-3 text-sm font-medium hover:bg-accent" href="#fork-skill">
        <GitForkIcon aria-hidden="true" className="size-4" /> Fork
      </a>
      <a className="inline-flex h-9 items-center justify-center gap-2 rounded-md border px-3 text-sm font-medium hover:bg-accent" href="#rate-skill">
        <StarIcon aria-hidden="true" className="size-4" /> Rate
      </a>
      {isOwner && (
        <a className="inline-flex h-9 items-center justify-center rounded-md border px-3 text-sm font-medium hover:bg-accent" href="#skill-versions">
          View versions
        </a>
      )}
      <p className="sr-only" role="status" aria-live="polite">{message}</p>
    </nav>
  )
}
