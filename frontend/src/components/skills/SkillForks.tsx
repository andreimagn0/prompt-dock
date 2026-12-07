"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useAuth } from "@/context/AuthContext"
import { getErrorMessage, isNotFoundError } from "@/api/api"
import { getSkill, type Skill } from "@/api/skills"
import { createFork, getForks, type ForkedSkill } from "@/api/community"
import { ErrorState } from "@/components/common/ErrorState"
import { LoadingState } from "@/components/common/LoadingState"
import { Button, buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { SkillBreadcrumb } from "./SkillBreadcrumb"
import { SkillNotFound } from "./SkillNotFound"
import { PromptText } from "./PromptText"
import { StarIcon } from "lucide-react"
import { SkillRemixGraph } from "./SkillRemixGraph"

type Props = { skillId: number }
type Sort = "rated" | "new"

const sorts: { value: Sort; label: string }[] = [
  { value: "rated", label: "Top rated" },
  { value: "new", label: "New" },
]

function sortForks(forks: ForkedSkill[], sort: Sort) {
  return [...forks].sort((a, b) =>
    sort === "rated"
      ? (b.average_rating ?? -1) - (a.average_rating ?? -1)
      : b.created_at.localeCompare(a.created_at)
  )
}

function stars(rating: number | null) {
  if (rating === null) return "No ratings yet"
  return (
    <span className="inline-flex items-center gap-1">
      <StarIcon className="size-4 fill-[#f5b301] text-[#f5b301]" aria-hidden="true" />
      {rating.toFixed(1)}
    </span>
  )
}

const contentBox =
  "min-h-40 rounded-[20px] border-[1.5px] bg-card p-5"

// All forks of a skill: pick one on the left to compare it with the original.
export function SkillForks({ skillId }: Props) {
  const { user } = useAuth()
  const router = useRouter()
  const [original, setOriginal] = useState<Skill | null>(null)
  const [forks, setForks] = useState<ForkedSkill[]>([])
  const [error, setError] = useState<"not-found" | "failed" | null>(null)
  const [loading, setLoading] = useState(true)
  const [attempt, setAttempt] = useState(0)
  const [sort, setSort] = useState<Sort>("rated")
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [forkPending, setForkPending] = useState(false)
  const [forkMessage, setForkMessage] = useState("")

  useEffect(() => {
    let active = true
    Promise.all([getSkill(skillId), getForks(skillId)])
      .then(([skill, list]) => {
        if (!active) return
        setOriginal(skill)
        setForks(list)
      })
      .catch((err: unknown) => {
        if (active) setError(isNotFoundError(err) ? "not-found" : "failed")
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [skillId, attempt])

  if (!loading && error === "not-found") return <SkillNotFound />

  if (loading) return <LoadingState />

  if (error || !original) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold">Forks</h1>
        <ErrorState
          message="These forks couldn't be loaded. Please try again."
          onRetry={() => {
            setLoading(true)
            setError(null)
            setAttempt((n) => n + 1)
          }}
        />
      </div>
    )
  }

  const sorted = sortForks(forks, sort)
  const selected = sorted.find((f) => f.id === selectedId) ?? sorted[0]

  async function forkThisFork() {
    if (!selected || forkPending) return
    setForkPending(true)
    setForkMessage("")
    try {
      const fork = await createFork({ original_skill_id: selected.id })
      router.push(`/skills/${fork.forked_skill_id}`)
    } catch (err) {
      setForkMessage(getErrorMessage(err))
      setForkPending(false)
    }
  }

  return (
    <div className="space-y-6">
      <SkillBreadcrumb skill={original} current="forks" />

      <SkillRemixGraph skill={original} directForks={forks} />

      <div className="grid gap-8 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <section className="space-y-4" aria-labelledby="forks-heading">
          <h1 id="forks-heading" className="text-4xl font-bold">
            {forks.length} {forks.length === 1 ? "fork" : "forks"}
          </h1>

          {forks.length === 0 ? (
            <p className="text-muted-foreground">
              Nobody has forked{" "}
              <Link href={`/skills/${original.id}`} className="text-foreground underline underline-offset-4">
                {original.title}
              </Link>{" "}
              yet.
            </p>
          ) : (
            <>
              <div className="flex gap-2" role="group" aria-label="Sort forks">
                {sorts.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={sort === option.value}
                    onClick={() => setSort(option.value)}
                    className={cn(
                      "rounded-lg border-2 bg-card px-4 py-1.5 text-xs font-bold",
                      sort === option.value && "border-primary bg-primary text-primary-foreground"
                    )}
                  >
                    {option.label}
                  </button>
                ))}
              </div>

              <ul className="space-y-3">
                {sorted.map((fork) => (
                  <li key={fork.id}>
                    <button
                      type="button"
                      aria-pressed={fork.id === selected?.id}
                      onClick={() => setSelectedId(fork.id)}
                      className={cn(
                        "w-full rounded-[20px] border-2 bg-card px-4 py-3 text-left hover:border-primary/50",
                        fork.id === selected?.id && "border-primary bg-secondary"
                      )}
                    >
                      <span className="block font-bold">
                        @{fork.author.username} · {stars(fork.average_rating)}
                      </span>
                      <span className="block text-foreground/75">
                        “{fork.description}”
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        {selected && (
          <section
            className="min-w-0 space-y-4 lg:border-l lg:pl-8"
            aria-labelledby="compare-heading"
          >
            <h2 id="compare-heading" className="text-xl font-bold">
              Original (@{original.author.username}) vs @{selected.author.username}’s fork
            </h2>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="min-w-0 space-y-2">
                <h3 className="text-sm text-muted-foreground">Original: {original.title}</h3>
                <div className={contentBox}><PromptText text={original.content} /></div>
              </div>
              <div className="min-w-0 space-y-2">
                <h3 className="text-sm text-muted-foreground">Fork: {selected.title}</h3>
                <div className={contentBox}><PromptText text={selected.content} /></div>
              </div>
            </div>

            <p className="flex justify-end text-sm">{stars(selected.average_rating)}</p>

            <div className="flex flex-wrap gap-3">
              <Link
                href={`/skills/${selected.id}`}
                className={buttonVariants({ size: "lg" })}
              >
                Open fork
              </Link>
              {user && (
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  onClick={forkThisFork}
                  disabled={forkPending}
                >
                  {forkPending ? "Creating fork..." : "Fork this fork"}
                </Button>
              )}
            </div>
            {forkMessage && (
              <p className="text-sm" role="status">
                {forkMessage}
              </p>
            )}
          </section>
        )}
      </div>
    </div>
  )
}
