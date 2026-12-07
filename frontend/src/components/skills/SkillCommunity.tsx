"use client"

import { useEffect, useState, type ReactNode } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useAuth } from "@/context/AuthContext"
import { getErrorMessage } from "@/api/api"
import { getSkill, type Skill } from "@/api/skills"
import {
  createFork,
  createVersion,
  getForks,
  getMyRating,
  getSavedSkills,
  getVersions,
  rateSkill,
  saveSkill,
  unsaveSkill,
  type ForkedSkill,
  type SkillVersion,
} from "@/api/community"
import { Button } from "@/components/ui/button"
import { findVariables, applyPromptVariables } from "@/lib/promptVariables"
import { SkillComments } from "./SkillComments"

type Props = {
  skill: Skill
  children: ReactNode // the skill content, shown first in the main column
  details: ReactNode // version and dates, shown in the side column
}

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" })

function formatDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : dateFormat.format(date)
}

export function SkillCommunity({ skill, children, details }: Props) {
  const { user } = useAuth()
  const router = useRouter()

  const [average, setAverage] = useState(skill.average_rating)
  const [rating, setRating] = useState(0)
  const [myRating, setMyRating] = useState(0) // what the server has saved
  const [ratingPending, setRatingPending] = useState(false)
  const [ratingMessage, setRatingMessage] = useState("")

  const [saved, setSaved] = useState(false)
  const [savePending, setSavePending] = useState(false)
  const [saveMessage, setSaveMessage] = useState("")

  const [versions, setVersions] = useState<SkillVersion[]>([])
  const [compareVersions, setCompareVersions] = useState<[number, number]>([0, 0])
  const [playgroundValues, setPlaygroundValues] = useState<Record<string, string>>({})
  const [comparisonMessage, setComparisonMessage] = useState("")
  const [versionsLoading, setVersionsLoading] = useState(true)
  const [versionsError, setVersionsError] = useState("")
  const [versionPending, setVersionPending] = useState(false)
  const [versionMessage, setVersionMessage] = useState("")

  const [forkPending, setForkPending] = useState(false)
  const [forkMessage, setForkMessage] = useState("")
  const [forks, setForks] = useState<ForkedSkill[]>([])
  const [forksError, setForksError] = useState(false)

  useEffect(() => {
    let active = true

    getForks(skill.id)
      .then((data) => {
        if (active) setForks(data)
      })
      .catch(() => {
        if (active) setForksError(true)
      })

    return () => {
      active = false
    }
  }, [skill.id])

  useEffect(() => {
    let active = true

    getVersions(skill.id)
      .then((data) => {
        if (active) {
          setVersions(data)
          if (data.length > 1) {
            const ordered = [...data].sort((a, b) => a.version_number - b.version_number)
            setCompareVersions([ordered[0].version_number, ordered[ordered.length - 1].version_number])
          }
        }
      })
      .catch(() => {
        if (active) setVersionsError("Unable to load version history.")
      })
      .finally(() => {
        if (active) setVersionsLoading(false)
      })

    return () => {
      active = false
    }
  }, [skill.id])

  useEffect(() => {
    if (!user) return

    let active = true

    getSavedSkills()
      .then((data) => {
        if (active) setSaved(data.some((item) => item.skill_id === skill.id))
      })
      .catch(() => {
        if (active) setSaveMessage("Unable to check saved status.")
      })

    return () => {
      active = false
    }
  }, [user, skill.id])

  useEffect(() => {
    if (!user) return

    let active = true

    getMyRating(skill.id)
      .then((data) => {
        if (active && data) {
          setRating(data.value)
          setMyRating(data.value)
        }
      })
      .catch(() => {
        if (active) setRatingMessage("Unable to load your rating.")
      })

    return () => {
      active = false
    }
  }, [user, skill.id])

  async function submitRating() {
    if (!user || rating < 1 || rating > 5 || ratingPending) return

    setRatingPending(true)
    setRatingMessage("")

    try {
      await rateSkill(skill.id, { value: rating })
      setMyRating(rating)
      setRatingMessage("Your rating was submitted.")
      const updated = await getSkill(skill.id)
      setAverage(updated.average_rating)
    } catch (error) {
      setRatingMessage(getErrorMessage(error))
    } finally {
      setRatingPending(false)
    }
  }

  async function toggleSave() {
    if (!user || savePending) return

    setSavePending(true)
    setSaveMessage("")

    try {
      if (saved) {
        await unsaveSkill(skill.id)
        setSaved(false)
        setSaveMessage("Skill removed from your saved skills.")
      } else {
        await saveSkill(skill.id)
        setSaved(true)
        setSaveMessage("Skill saved.")
      }
    } catch (error) {
      setSaveMessage(getErrorMessage(error))
    } finally {
      setSavePending(false)
    }
  }

  async function saveVersion() {
    if (!user || user.id !== skill.user_id || versionPending) return

    setVersionPending(true)
    setVersionMessage("")

    // A snapshot of the skill as it is now, so it gets the current version number
    const versionNumber = skill.current_version

    try {
      const created = await createVersion(skill.id, {
        version_number: versionNumber,
        title: skill.title,
        description: skill.description,
        content: skill.content,
      })

      setVersions((previous) =>
        [...previous, created].sort(
          (a, b) => b.version_number - a.version_number
        )
      )
      setVersionMessage(`Version ${versionNumber} saved.`)
    } catch (error) {
      setVersionMessage(getErrorMessage(error))
    } finally {
      setVersionPending(false)
    }
  }

  async function forkSkill() {
    if (!user || forkPending) return

    setForkPending(true)
    setForkMessage("")

    try {
      // the server copies the skill and records the fork in one transaction,
      // so a failure never leaves a half-made copy behind
      const fork = await createFork({ original_skill_id: skill.id })

      setForkMessage("Fork created successfully.")
      router.push(`/skills/${fork.forked_skill_id}`)
    } catch (error) {
      setForkMessage(getErrorMessage(error))
    } finally {
      setForkPending(false)
    }
  }

  const isOwner = user?.id === skill.user_id
  const currentSnapshotSaved = versions.some(
    (version) => version.version_number === skill.current_version
  )
  const comparedVersions = compareVersions.map((number) =>
    versions.find((version) => version.version_number === number)
  )
  const names = new Set<string>()
  comparedVersions.forEach((version) => {
    if (version?.content) findVariables(version.content).forEach((name) => names.add(name))
  })
  const comparisonVariables = [...names]
  const completedPrompts = comparedVersions.map((version) =>
    version?.content ? applyPromptVariables(version.content, playgroundValues) : ""
  )

  async function copyCompletedPrompt(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value)
      setComparisonMessage(`${label} copied.`)
    } catch {
      setComparisonMessage("Clipboard access failed. Please copy the result manually.")
    }
  }

  // Comments sit below both columns, so on phones the actions come before them
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0 space-y-8">
        {children}

        <section className="space-y-3" aria-labelledby="skill-versions-heading">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="skill-versions-heading" className="text-lg font-semibold">
              Saved versions
            </h2>
            {isOwner && (
              <Button
                type="button"
                variant="outline"
                onClick={saveVersion}
                disabled={versionPending || versionsLoading || currentSnapshotSaved}
              >
                {versionPending
                  ? "Saving..."
                  : currentSnapshotSaved
                    ? `Version ${skill.current_version} saved`
                    : `Save snapshot of version ${skill.current_version}`}
              </Button>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            Every edit raises the version number (this skill is on version{" "}
            {skill.current_version}). Snapshots are copies the owner chose to
            keep, so you can see how it changed.
          </p>

          {versionsLoading && (
            <p className="text-sm text-muted-foreground">Loading versions...</p>
          )}

          {versionsError && (
            <p className="text-sm text-destructive" role="alert">
              {versionsError}
            </p>
          )}

          {!versionsLoading && !versionsError && versions.length === 0 && (
            <p className="text-sm text-muted-foreground">
              No snapshots saved yet.
            </p>
          )}

          {versions.length > 0 && (
            <ul className="space-y-3">
              {versions.map((version) => (
                <li key={version.id} className="rounded-lg bg-muted p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">
                      Version {version.version_number}: {version.title}
                    </span>
                    <time className="text-sm text-muted-foreground">
                      {formatDate(version.created_at)}
                    </time>
                  </div>
                  {version.description && (
                    <p className="mt-1 text-sm text-muted-foreground">
                      {version.description}
                    </p>
                  )}
                  {version.content && (
                    <details className="mt-2">
                      <summary className="cursor-pointer text-sm">
                        View version content
                      </summary>
                      <pre className="mt-2 whitespace-pre-wrap break-words rounded-lg bg-background p-3 text-sm">
                        {version.content}
                      </pre>
                    </details>
                  )}
                </li>
              ))}
            </ul>
          )}

          {versions.length > 1 && comparedVersions[0] && comparedVersions[1] && (
            <section className="space-y-3 rounded-lg border p-3" aria-labelledby="version-comparison-heading">
              <h3 id="version-comparison-heading" className="font-medium">Compare versions</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                {([0, 1] as const).map((index) => (
                  <label key={index} className="space-y-1 text-sm">
                    <span className="text-muted-foreground">{index === 0 ? "First version" : "Second version"}</span>
                    <select
                      aria-label={index === 0 ? "First version" : "Second version"}
                      className="h-9 w-full rounded-md border bg-background px-2"
                      value={compareVersions[index]}
                      onChange={(event) => setCompareVersions((previous) => {
                        const next: [number, number] = [...previous]
                        next[index] = Number(event.target.value)
                        return next
                      })}
                    >
                      {[...versions].sort((a, b) => a.version_number - b.version_number).map((version) => (
                        <option key={version.id} value={version.version_number}>Version {version.version_number}</option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {comparedVersions.map((version, index) => {
                  const other = comparedVersions[index === 0 ? 1 : 0]
                  return (
                    <article key={version!.id} className="min-w-0 space-y-2 rounded-md bg-muted p-3">
                      <h4 className="font-medium">Version {version!.version_number}: {version!.title}</h4>
                      <p className={version!.description !== other!.description ? "rounded bg-amber-100 p-2 text-foreground dark:bg-amber-950" : "p-2"}>{version!.description || "No description"}</p>
                      <pre className={`whitespace-pre-wrap break-words rounded p-2 text-sm ${version!.content !== other!.content ? "bg-amber-100 text-foreground dark:bg-amber-950" : "bg-background"}`}>{version!.content || "No content"}</pre>
                    </article>
                  )
                })}
              </div>
              {comparisonVariables.length > 0 && (
                <fieldset className="space-y-2 rounded-md border p-3">
                  <legend className="px-1 text-sm font-medium">Same sample input for both versions</legend>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {comparisonVariables.map((name) => (
                      <label key={name} className="space-y-1 text-sm">
                        <span>{name}</span>
                        <input className="h-9 w-full rounded-md border bg-background px-3" value={playgroundValues[name] ?? ""} onChange={(event) => setPlaygroundValues((previous) => ({ ...previous, [name]: event.target.value }))} />
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
              <div className="grid gap-3 sm:grid-cols-2" aria-label="Completed prompt comparison">
                {completedPrompts.map((prompt, index) => (
                  <section key={compareVersions[index]} className="min-w-0 space-y-2 rounded-md border p-3" aria-label={`Completed version ${compareVersions[index]}`}>
                    <h4 className="font-medium">Completed version {compareVersions[index]}</h4>
                    <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded bg-muted p-3 text-sm">{prompt || "Choose two saved versions to preview."}</pre>
                    <Button type="button" variant="outline" size="sm" onClick={() => void copyCompletedPrompt(prompt, `Version ${compareVersions[index]}`)} disabled={!prompt}>Copy result</Button>
                  </section>
                ))}
              </div>
              <p className="sr-only" role="status" aria-live="polite">{comparisonMessage}</p>
            </section>
          )}

          {versionMessage && (
            <p className="text-sm" role="status">
              {versionMessage}
            </p>
          )}
        </section>
      </div>

      <aside className="space-y-4 lg:row-span-2" aria-label="Community">
        <section className="space-y-3 rounded-[20px] border bg-card p-5">
          <h2 className="font-semibold">Save and fork</h2>
          {user ? (
            <div className="flex flex-col gap-2">
              <Button
                type="button"
                onClick={toggleSave}
                disabled={savePending}
              >
                {savePending
                  ? "Updating..."
                  : saved
                    ? "Remove from saved skills"
                    : "Save skill"}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={forkSkill}
                disabled={forkPending}
              >
                {forkPending ? "Creating fork..." : "Fork this skill"}
              </Button>
              <p className="text-sm text-muted-foreground">
                Saved skills show on your{" "}
                <Link
                  href="/profile"
                  className="text-primary underline underline-offset-4"
                >
                  profile
                </Link>
                . A fork is your own copy that you can edit.
              </p>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Log in to save or fork this skill.
            </p>
          )}
          {saveMessage && (
            <p className="text-sm" role="status">
              {saveMessage}
            </p>
          )}
          {forkMessage && (
            <p className="text-sm" role="status">
              {forkMessage}
            </p>
          )}
        </section>

        <section className="space-y-3 rounded-[20px] border bg-card p-5">
          <h2 className="font-semibold">Rating</h2>
          <p className="text-sm text-muted-foreground">
            Average rating:{" "}
            {average === null
              ? "Not rated yet"
              : `${average.toFixed(1)} out of 5`}
          </p>

          {user ? (
            <>
              <div className="flex items-center gap-1" role="group" aria-label="Choose a rating">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-label={`${value} star${value === 1 ? "" : "s"}`}
                    aria-pressed={rating === value}
                    onClick={() => setRating(value)}
                    className={`rounded p-1 text-2xl ${
                      rating >= value ? "text-[#f5b301]" : "text-muted-foreground"
                    }`}
                  >
                    {rating >= value ? "★" : "☆"}
                  </button>
                ))}
              </div>
              {myRating > 0 && (
                <p className="text-sm text-muted-foreground">
                  You rated this {myRating} out of 5.
                </p>
              )}
              <Button
                type="button"
                variant="outline"
                onClick={submitRating}
                disabled={rating < 1 || rating === myRating || ratingPending}
              >
                {ratingPending
                  ? "Submitting..."
                  : myRating > 0
                    ? "Update rating"
                    : "Submit rating"}
              </Button>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              Log in to rate this skill.
            </p>
          )}

          {ratingMessage && (
            <p className="text-sm" role="status">
              {ratingMessage}
            </p>
          )}
        </section>

        <section className="space-y-3 rounded-[20px] border bg-card p-5">
          <h2 className="font-semibold">Forks</h2>
          {forksError ? (
            <p className="text-sm text-destructive" role="alert">
              Unable to load forks.
            </p>
          ) : forks.length === 0 ? (
            <p className="text-sm text-muted-foreground">No forks yet.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {forks.map((fork) => (
                <li key={fork.id}>
                  <Link
                    href={`/skills/${fork.id}`}
                    className="font-medium underline-offset-4 hover:underline"
                  >
                    {fork.title}
                  </Link>
                  <span className="text-muted-foreground">
                    {" "}by @{fork.author.username}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {forks.length > 0 && (
            <Link
              href={`/skills/${skill.id}/forks`}
              className="block text-sm text-primary underline-offset-4 hover:underline"
            >
              Compare all {forks.length} →
            </Link>
          )}
        </section>

        <section className="space-y-3 rounded-[20px] border bg-card p-5">
          <h2 className="sr-only">Details</h2>
          {details}
        </section>
      </aside>

      <div className="min-w-0">
        <SkillComments skillId={skill.id} />
      </div>
    </div>
  )
}
