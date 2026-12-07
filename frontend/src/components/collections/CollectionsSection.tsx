"use client"

import { useEffect, useState, type SubmitEvent } from "react"
import Link from "next/link"
import { FolderOpenIcon } from "lucide-react"
import { getErrorMessage } from "@/api/api"
import {
  createCollection,
  deleteCollection,
  getCollections,
  renameCollection,
  type Collection,
} from "@/api/collections"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LoadingState } from "@/components/common/LoadingState"
import { ErrorState } from "@/components/common/ErrorState"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog"

const skillCount = (n: number) => `${n} ${n === 1 ? "skill" : "skills"}`

// The profile's list of private collections: create, rename, delete, open.
export function CollectionsSection() {
  const [collections, setCollections] = useState<Collection[] | null>(null)
  const [loadError, setLoadError] = useState("")
  const [name, setName] = useState("")
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    getCollections()
      .then(setCollections)
      .catch((err) => setLoadError(getErrorMessage(err)))
  }, [])

  async function handleCreate(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault()
    setError("")
    setCreating(true)
    try {
      const created = await createCollection(name)
      setCollections((list) => [created, ...(list ?? [])])
      setName("")
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setCreating(false)
    }
  }

  const replace = (updated: Collection) =>
    setCollections((list) => list?.map((c) => (c.id === updated.id ? updated : c)) ?? null)
  const remove = (id: number) =>
    setCollections((list) => list?.filter((c) => c.id !== id) ?? null)

  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-2xl font-semibold">Collections</h2>

      <form onSubmit={handleCreate} className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="flex flex-1 flex-col gap-1.5">
          <Label htmlFor="new-collection" className="text-sm font-semibold">New collection name</Label>
          <Input
            id="new-collection"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="School, Coding, Work…"
            maxLength={50}
            required
          />
        </div>
        <Button type="submit" disabled={creating || !name.trim()}>
          {creating ? "Creating..." : "Create"}
        </Button>
      </form>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      {loadError ? (
        <ErrorState message={loadError} />
      ) : !collections ? (
        <LoadingState />
      ) : collections.length === 0 ? (
        <p className="rounded-[20px] border border-dashed p-6 text-center text-muted-foreground">
          No collections yet. Make one for School, Coding or Work.
        </p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {collections.map((c) => (
            <CollectionRow key={c.id} collection={c} onRenamed={replace} onDeleted={remove} />
          ))}
        </ul>
      )}
    </section>
  )
}

type RowProps = {
  collection: Collection
  onRenamed: (c: Collection) => void
  onDeleted: (id: number) => void
}

function CollectionRow({ collection, onRenamed, onDeleted }: RowProps) {
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(collection.name)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")

  async function handleRename(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault()
    setError("")
    setPending(true)
    try {
      onRenamed(await renameCollection(collection.id, name))
      setEditing(false)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setPending(false)
    }
  }

  async function handleDelete() {
    setError("")
    setPending(true)
    try {
      await deleteCollection(collection.id)
      onDeleted(collection.id)
    } catch (err) {
      setError(getErrorMessage(err))
      setPending(false)
    }
  }

  return (
    <li className="flex flex-col gap-3 rounded-[20px] bg-card p-5 ring-1 ring-border">
      {editing ? (
        <form onSubmit={handleRename} className="flex flex-col gap-2">
          <Label htmlFor={`rename-${collection.id}`} className="sr-only">
            New name for {collection.name}
          </Label>
          <Input
            id={`rename-${collection.id}`}
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={50}
            required
            autoFocus
          />
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={pending || !name.trim()}>
              {pending ? "Saving..." : "Save"}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => { setEditing(false); setName(collection.name) }}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <Link href={`/collections/${collection.id}`} className="group flex items-center gap-3 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary">
            <FolderOpenIcon className="size-5" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block truncate font-heading text-lg font-semibold group-hover:underline">{collection.name}</span>
            <span className="block text-sm text-muted-foreground">{skillCount(collection.skill_ids.length)}</span>
          </span>
        </Link>
      )}

      {!editing && (
        <div className="flex gap-2">
          <Button size="sm" variant="ghost" onClick={() => setEditing(true)} aria-label={`Rename ${collection.name}`}>
            Rename
          </Button>
          <AlertDialog>
            <AlertDialogTrigger render={<Button size="sm" variant="ghost" className="text-destructive" aria-label={`Delete ${collection.name}`} />}>
              Delete
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete this collection?</AlertDialogTitle>
                <AlertDialogDescription>
                  “{collection.name}” will be removed. The skills in it are not deleted.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction variant="destructive" onClick={handleDelete} disabled={pending}>
                  Delete
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </li>
  )
}
