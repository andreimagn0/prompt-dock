"use client"

import type { KeyboardEvent } from "react"
import { XIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { MAX_TAGS } from "@/lib/tags"

type Props = {
  id: string
  tags: string[]
  // text typed but not yet added as a tag
  draft: string
  error?: string
  onDraftChange: (draft: string) => void
  // add whatever is in the draft (Enter or comma)
  onCommit: () => void
  onRemove: (tag: string) => void
}

// Tags as removable chips plus a text box. Enter or a comma adds what was
// typed; the parent form also adds it on submit so nothing typed is lost.
export function TagInput({
  id,
  tags,
  draft,
  error,
  onDraftChange,
  onCommit,
  onRemove,
}: Props) {
  const hintId = `${id}-hint`
  const errorId = `${id}-error`

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault()
      onCommit()
    } else if (event.key === "Backspace" && !draft && tags.length > 0) {
      onRemove(tags[tags.length - 1])
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>Tags (optional)</Label>
      {tags.length > 0 && (
        <ul aria-label="Added tags" className="flex flex-wrap gap-2">
          {tags.map((tag) => (
            <li key={tag}>
              <Badge variant="secondary" className="h-7 gap-1 pr-1 text-sm">
                {tag}
                <button
                  type="button"
                  className="rounded-full p-0.5 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  aria-label={`Remove tag ${tag}`}
                  onClick={() => onRemove(tag)}
                >
                  <XIcon className="size-3.5" aria-hidden="true" />
                </button>
              </Badge>
            </li>
          ))}
        </ul>
      )}
      <Input
        id={id}
        className="md:w-64"
        placeholder="e.g. email, code-review"
        value={draft}
        onChange={(e) => onDraftChange(e.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={() => draft.trim() && onCommit()}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${hintId} ${errorId}` : hintId}
      />
      <p id={hintId} className="text-sm text-muted-foreground">
        Up to {MAX_TAGS}. Press Enter or type a comma to add one. Use letters,
        numbers, and hyphens.
      </p>
      {error && (
        <p id={errorId} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
