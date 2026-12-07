import Link from "next/link"
import type { Category } from "@/api/categories"
import type { Skill } from "@/api/skills"
import { EmptyState } from "@/components/common/EmptyState"
import { ErrorState } from "@/components/common/ErrorState"
import { LoadingState } from "@/components/common/LoadingState"
import { SkillGrid } from "@/components/skills/SkillGrid"

type Props = {
  id: string
  title: string
  description?: string
  link?: { href: string; label: string }
  skills: Skill[] | null
  categories: Category[]
  loading: boolean
  error: string
  errorMessage: string
  onRetry: () => void
  emptyMessage: string
  emptyAction?: React.ReactNode
}

// One row of skills on the home page, with its own loading, error, and empty
// states, so one failed request doesn't hide the other sections
export function HubSection({
  id,
  title,
  description,
  link,
  skills,
  categories,
  loading,
  error,
  errorMessage,
  onRetry,
  emptyMessage,
  emptyAction,
}: Props) {
  const headingId = `${id}-heading`

  return (
    <section aria-labelledby={headingId} className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="space-y-1">
          <h2 id={headingId} className="text-xl font-semibold">
            {title}
          </h2>
          {description && (
            <p className="text-sm text-muted-foreground">{description}</p>
          )}
        </div>
        {link && (
          <Link
            href={link.href}
            className="text-sm text-primary underline-offset-4 hover:underline"
          >
            {link.label} →
          </Link>
        )}
      </div>

      <div aria-live="polite" aria-busy={loading}>
        {loading && <LoadingState />}

        {!loading && error && (
          <ErrorState message={errorMessage} onRetry={onRetry} />
        )}

        {!loading && !error && skills?.length === 0 && (
          <EmptyState message={emptyMessage} action={emptyAction} />
        )}

        {!loading && !error && skills && skills.length > 0 && (
          <SkillGrid
            skills={skills}
            categories={categories}
            headingLevel="h3"
          />
        )}
      </div>
    </section>
  )
}
