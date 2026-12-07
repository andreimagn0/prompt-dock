"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { ArrowLeftIcon } from "lucide-react"
import { getErrorMessage, isNotFoundError } from "@/api/api"
import { getCollection, removeFromCollection, type CollectionDetail } from "@/api/collections"
import { getCategories, type Category } from "@/api/categories"
import { buttonVariants, Button } from "@/components/ui/button"
import { SkillCard } from "@/components/skills/SkillCard"
import { LoadingState } from "@/components/common/LoadingState"
import { ErrorState } from "@/components/common/ErrorState"
import { cn } from "@/lib/utils"

export default function CollectionPage() {
  const { collectionId } = useParams<{ collectionId: string }>()
  const id = Number(collectionId)
  const [collection, setCollection] = useState<CollectionDetail | null>(null)
  const [categories, setCategories] = useState<Category[]>([])
  const [error, setError] = useState("")

  useEffect(() => {
    getCollection(id)
      .then(setCollection)
      .catch((err) => setError(isNotFoundError(err) ? "Collection not found." : getErrorMessage(err)))
    getCategories().then(setCategories).catch(() => {})
  }, [id])

  async function handleRemove(skillId: number) {
    setError("")
    try {
      await removeFromCollection(id, skillId)
      setCollection((c) => c && { ...c, skills: c.skills.filter((s) => s.id !== skillId) })
    } catch (err) {
      setError(getErrorMessage(err))
    }
  }

  const back = (
    <Link href="/profile" className={cn(buttonVariants({ variant: "ghost" }), "-ml-4 self-start")}>
      <ArrowLeftIcon aria-hidden="true" />
      Profile
    </Link>
  )

  if (!collection) {
    return (
      <div className="flex flex-col gap-6">
        {back}
        {error ? <ErrorState message={error} /> : <LoadingState />}
      </div>
    )
  }

  const categoryName = (categoryId: number) => categories.find((c) => c.id === categoryId)?.name

  return (
    <div className="flex flex-col gap-6">
      {back}
      <header className="flex flex-col gap-1">
        <h1 className="text-4xl font-bold break-words">{collection.name}</h1>
        <p className="text-muted-foreground">Only you can see this collection.</p>
      </header>

      {error && <ErrorState message={error} />}

      {collection.skills.length === 0 ? (
        <p className="rounded-[20px] border border-dashed p-8 text-center text-muted-foreground">
          Nothing here yet. Add skills from a skill&apos;s page.
        </p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {collection.skills.map((skill) => (
            <li key={skill.id} className="flex flex-col gap-2">
              <SkillCard skill={skill} categoryName={categoryName(skill.category_id)} from={`/collections/${id}`} />
              <Button
                variant="ghost"
                size="sm"
                className="self-start"
                onClick={() => handleRemove(skill.id)}
                aria-label={`Remove ${skill.title}`}
              >
                Remove from collection
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
