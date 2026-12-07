"use client"

import { useId, useState, type SubmitEvent } from "react"
import { ChevronDownIcon } from "lucide-react"
import { getErrorMessage } from "@/api/api"
import {
  addToCollection,
  createCollection,
  getCollections,
  removeFromCollection,
  type Collection,
} from "@/api/collections"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"

type Props = { skillId: number }

// A disclosure in the skill page's Save and fork box. Collections load the
// first time it opens; each checkbox adds or removes this skill.
export function AddToCollection({ skillId }: Props) {
  const panelId = useId()
  const [open, setOpen] = useState(false)
  const [collections, setCollections] = useState<Collection[] | null>(null)
  const [pendingId, setPendingId] = useState<number | null>(null)
  const [name, setName] = useState("")
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState("")

  function toggleOpen() {
    const next = !open
    setOpen(next)
    if (next && !collections) {
      getCollections()
        .then(setCollections)
        .catch((err) => setError(getErrorMessage(err)))
    }
  }

  const replace = (updated: Collection) =>
    setCollections((list) => list?.map((c) => (c.id === updated.id ? updated : c)) ?? null)

  async function toggle(collection: Collection) {
    const inIt = collection.skill_ids.includes(skillId)
    setError("")
    setPendingId(collection.id)
    try {
      if (inIt) {
        await removeFromCollection(collection.id, skillId)
        replace({ ...collection, skill_ids: collection.skill_ids.filter((id) => id !== skillId) })
      } else {
        replace(await addToCollection(collection.id, skillId))
      }
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setPendingId(null)
    }
  }

  async function handleCreate(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault()
    setError("")
    setCreating(true)
    try {
      const created = await createCollection(name)
      const withSkill = await addToCollection(created.id, skillId)
      setCollections((list) => [withSkill, ...(list ?? [])])
      setName("")
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <Button type="button" variant="outline" aria-expanded={open} aria-controls={panelId} onClick={toggleOpen}>
        Add to collection
        <ChevronDownIcon className={cn("transition-transform motion-reduce:transition-none", open && "rotate-180")} aria-hidden="true" />
      </Button>

      {open && (
        <div id={panelId} className="flex flex-col gap-3 rounded-xl bg-muted p-3">
          {collections === null && !error ? (
            <p className="text-sm text-muted-foreground">Loading collections...</p>
          ) : collections && collections.length > 0 ? (
            <ul className="flex flex-col gap-1">
              {collections.map((c) => (
                <li key={c.id}>
                  <label className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm font-semibold hover:bg-card">
                    <input
                      type="checkbox"
                      className="size-4"
                      checked={c.skill_ids.includes(skillId)}
                      disabled={pendingId === c.id}
                      onChange={() => toggle(c)}
                    />
                    <span className="truncate">{c.name}</span>
                  </label>
                </li>
              ))}
            </ul>
          ) : collections ? (
            <p className="text-sm text-muted-foreground">You don&apos;t have any collections yet.</p>
          ) : null}

          <form onSubmit={handleCreate} className="flex flex-col gap-2">
            <Label htmlFor={`${panelId}-name`} className="text-sm font-semibold">New collection name</Label>
            <Input
              id={`${panelId}-name`}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="School, Coding, Work…"
              maxLength={50}
              required
            />
            <Button type="submit" size="sm" disabled={creating || !name.trim()}>
              {creating ? "Creating..." : "Create and add"}
            </Button>
          </form>

          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </div>
      )}
    </div>
  )
}
