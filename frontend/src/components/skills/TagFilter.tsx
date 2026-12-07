"use client"

import { CheckIcon } from "lucide-react"
import type { TagCount } from "@/api/tags"
import { Button } from "@/components/ui/button"
import { MAX_TAGS } from "@/lib/tags"

type Props = {
  // tags currently filtering the results
  selected: string[]
  // most used tags, offered as quick filters
  popular: TagCount[]
  disabled?: boolean
  onToggle: (tag: string) => void
}

// Toggle buttons for filtering by tag. Selected tags come first and stay
// visible even when they aren't among the popular ones (e.g. from a link).
export function TagFilter({ selected, popular, disabled, onToggle }: Props) {
  const tags = [
    ...selected,
    ...popular.map((t) => t.name).filter((name) => !selected.includes(name)),
  ]
  const counts = new Map(popular.map((t) => [t.name, t.skill_count]))
  const full = selected.length >= MAX_TAGS

  if (tags.length === 0) return null

  return (
    <div
      role="group"
      aria-labelledby="tag-filter-label"
      aria-describedby="tag-filter-hint"
      className="flex flex-col gap-2"
    >
      <span id="tag-filter-label" className="text-sm font-medium">
        Tags
      </span>
      <p id="tag-filter-hint" className="sr-only">
        Skills must have every selected tag.
      </p>
      <ul className="flex flex-wrap gap-2">
        {tags.map((tag) => {
          const isSelected = selected.includes(tag)
          const count = counts.get(tag)
          return (
            <li key={tag}>
              <Button
                type="button"
                size="sm"
                variant={isSelected ? "secondary" : "outline"}
                aria-pressed={isSelected}
                disabled={disabled || (!isSelected && full)}
                onClick={() => onToggle(tag)}
              >
                {isSelected && <CheckIcon aria-hidden="true" />}
                {tag}
                {count !== undefined && (
                  <span className="text-muted-foreground">
                    <span className="sr-only">, </span>
                    {count}
                    <span className="sr-only">
                      {count === 1 ? " skill" : " skills"}
                    </span>
                  </span>
                )}
              </Button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
