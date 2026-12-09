"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import axios from "axios"
import { PencilIcon, StarIcon } from "lucide-react"
import { useAuth } from "@/context/AuthContext"
import { isNotFoundError } from "@/api/api"
import { getSkill, type Skill } from "@/api/skills"
import { tagHref } from "@/lib/discoveryQuery"
import { recordSkillView } from "@/lib/recentlyViewed"
import { ErrorState } from "@/components/common/ErrorState"
import { LoadingState } from "@/components/common/LoadingState"
import { Badge } from "@/components/ui/badge"
import { buttonVariants } from "@/components/ui/button"
import { categoryColor } from "@/lib/categoryColor"
import { cn } from "@/lib/utils"
import { BackToSkills } from "./BackToSkills"
import { DeleteSkillButton } from "./DeleteSkillButton"
import { SkillNotFound } from "./SkillNotFound"
import { useCategoryName } from "./CategoryName"
import { ForkedFrom } from "./ForkedFrom"
import { SkillAuthor } from "./SkillAuthor"
import { SkillCommunity } from "./SkillCommunity"
import { PromptText } from "./PromptText"
import { SkillActionBar } from "./SkillActionBar"
import { SkillShareCard } from "./SkillShareCard"

type Props = { skillId: number; from?: string | null }

type LoadError = "not-found" | "failed" | null

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" })

// Show the raw value rather than crash if the API ever sends a bad timestamp
function formatDate(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : dateFormat.format(date)
}

export function SkillDetail({ skillId, from }: Props) {
  const { user } = useAuth()
  const [skill, setSkill] = useState<Skill | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<LoadError>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()

    getSkill(skillId, { signal: controller.signal })
      .then((data) => {
        setSkill(data)
        setLoading(false)
      })
      .catch((err: unknown) => {
        if (axios.isCancel(err)) return
        // Keep backend error text out of the UI; map to friendly states
        setError(isNotFoundError(err) ? "not-found" : "failed")
        setLoading(false)
      })

    return () => controller.abort()
  }, [skillId, attempt])

  // Feeds "Recently viewed" on the welcome hub
  const userId = user?.id
  const viewedSkillId = skill?.id
  useEffect(() => {
    if (userId !== undefined && viewedSkillId !== undefined) {
      recordSkillView(userId, viewedSkillId)
    }
  }, [userId, viewedSkillId])

  function retry() {
    setLoading(true)
    setError(null)
    setAttempt((n) => n + 1)
  }

  const categoryName = useCategoryName(skill?.category_id)

  if (!loading && error === "not-found") return <SkillNotFound />

  const color = categoryColor(skill?.category_id, categoryName)

  return (
    <article className="space-y-6" aria-labelledby="skill-heading">
      <BackToSkills from={from} />

      <div aria-live="polite" aria-busy={loading} className="space-y-6">
        {loading && <LoadingState />}

        {!loading && error === "failed" && (
          <>
            <h1 id="skill-heading" className="text-2xl font-semibold">
              Skill
            </h1>
            <ErrorState
              message="This skill couldn't be loaded. Please try again."
              onRetry={retry}
            />
          </>
        )}

        {!loading && !error && skill && (
          <>
            <header className={cn("space-y-3 rounded-[20px] border-[1.5px] p-6 md:p-8", color.surface, color.border)}>
              <h1
                id="skill-heading"
                className="text-3xl font-semibold break-words md:text-4xl"
              >
                {skill.title}
              </h1>
              <p className="break-words text-muted-foreground">
                {skill.description}
              </p>
              <SkillAuthor author={skill.author} />
              {skill.parent_skill_id !== null && (
                <ForkedFrom originalId={skill.parent_skill_id} />
              )}

              <div className="flex flex-wrap items-center gap-2 text-sm">
                <Badge
                  variant="outline"
                  className="bg-card"
                  render={<Link href={`/categories/${skill.category_id}`} />}
                >
                  {categoryName ?? `Category #${skill.category_id}`}
                </Badge>
                {!skill.is_public && <Badge variant="outline" className="bg-card">Private</Badge>}
                {skill.tags.length > 0 && (
                  <ul aria-label="Tags" className="flex flex-wrap gap-1">
                    {skill.tags.map((tag) => (
                      <li key={tag}>
                        <Badge
                          variant="outline"
                          className="bg-card"
                          render={<Link href={tagHref(tag)} />}
                        >
                          <span className="sr-only">Skills tagged </span>
                          {tag}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                )}
                {skill.average_rating !== null && (
                  <span className="flex items-center gap-1 text-muted-foreground">
                    <StarIcon className="size-4 fill-[#f5b301] text-[#f5b301]" aria-hidden="true" />
                    <span>
                      <span className="sr-only">Average rating: </span>
                      {skill.average_rating.toFixed(1)}
                      <span className="sr-only"> out of 5</span>
                    </span>
                  </span>
                )}
              </div>

              {user?.id === skill.user_id && (
                <div className="flex flex-wrap gap-2">
                  <Link
                    href={`/skills/${skill.id}/edit`}
                    className={buttonVariants({ variant: "outline" })}
                  >
                    <PencilIcon aria-hidden="true" />
                    Edit skill
                  </Link>
                  <DeleteSkillButton
                    skillId={skill.id}
                    skillTitle={skill.title}
                    redirectTo={
                      skill.parent_skill_id !== null
                        ? `/skills/${skill.parent_skill_id}/forks`
                        : undefined
                    }
                  />
                </div>
              )}
            </header>
            <SkillShareCard skill={skill} categoryName={categoryName} />

            <SkillCommunity
              skill={skill}
              details={
                <dl className="grid grid-cols-3 gap-x-4 gap-y-2 text-sm lg:grid-cols-1">
                  <div>
                    <dt className="text-muted-foreground">Current version</dt>
                    <dd>{skill.current_version}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Created</dt>
                    <dd>
                      <time dateTime={skill.created_at}>
                        {formatDate(skill.created_at)}
                      </time>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Last updated</dt>
                    <dd>
                      <time dateTime={skill.updated_at}>
                        {formatDate(skill.updated_at)}
                      </time>
                    </dd>
                  </div>
                </dl>
              }
            >
              <section
                className="space-y-3"
                aria-labelledby="skill-content-heading"
              >
                <h2 id="skill-content-heading" className="text-lg font-semibold">
                  Skill content
                </h2>
                {/* Capped until the reader drags the corner (dragging sets an inline height) */}
                <div className={cn("resize-y overflow-y-auto rounded-[20px] border-[1.5px] bg-card p-5 md:p-6 [&:not([style])]:max-h-[32rem]", color.border)}>
                  <PromptText text={skill.content} />
                </div>
              </section>
              <SkillActionBar skill={skill} isOwner={user?.id === skill.user_id} loggedIn={user !== null} />
            </SkillCommunity>
          </>
        )}
      </div>
    </article>
  )
}
