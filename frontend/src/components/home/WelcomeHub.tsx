"use client"

import { useCallback, useMemo } from "react"
import Link from "next/link"
import { CompassIcon, LayoutGridIcon, PlusIcon, UserIcon } from "lucide-react"
import type { User } from "@/api/auth"
import { getCategories } from "@/api/categories"
import { getSavedSkills } from "@/api/community"
import { getMySkills } from "@/api/users"
import { buttonVariants } from "@/components/ui/button"
import { useAsyncData } from "@/hooks/useAsyncData"
import { HubSection } from "./HubSection"
import {
  loadRecentlyViewed,
  loadRecommendations,
  SECTION_SIZE,
  topCategoryId,
} from "./hubData"

const loadMySkills = () => getMySkills({ limit: SECTION_SIZE })
const loadCategories = () => getCategories()

const QUICK_ACTIONS = [
  { href: "/skills/new", label: "Create a skill", icon: PlusIcon },
  { href: "/discover", label: "Discover skills", icon: CompassIcon },
  { href: "/categories", label: "Browse categories", icon: LayoutGridIcon },
  { href: "/profile", label: "Open profile", icon: UserIcon },
]

const linkClass = "text-primary underline-offset-4 hover:underline"

export function WelcomeHub({ user }: { user: User }) {
  const userId = user.id

  const loadViewed = useCallback(() => loadRecentlyViewed(userId), [userId])
  const viewed = useAsyncData(loadViewed)
  const mine = useAsyncData(loadMySkills)
  const saved = useAsyncData(getSavedSkills)
  // Only used for badge names; cards fall back to "Category #id" without it
  const categories = useAsyncData(loadCategories).data ?? []

  // Recommendations build on what the user saved and created, so they wait
  // for both. If either fails they still load, from whatever is available.
  const savedSkills = useMemo(
    () => saved.data?.map((entry) => entry.skill) ?? [],
    [saved.data]
  )
  const favoriteCategory = topCategoryId([
    ...savedSkills,
    ...(mine.data?.data ?? []),
  ])
  const savedIdsKey = savedSkills.map((skill) => skill.id).join(",")
  const loadRecommended = useCallback(
    () =>
      loadRecommendations(
        userId,
        favoriteCategory,
        savedIdsKey ? savedIdsKey.split(",").map(Number) : []
      ),
    [userId, favoriteCategory, savedIdsKey]
  )
  const recommended = useAsyncData(loadRecommended, {
    enabled: !mine.loading && !saved.loading,
  })

  // Skip recently viewed skills that another section already shows, so the
  // same card doesn't appear twice; wait for those sections to know which
  const shownElsewhere = new Set([
    ...(mine.data?.data ?? []).map((skill) => skill.id),
    ...savedSkills.slice(0, SECTION_SIZE).map((skill) => skill.id),
  ])
  const viewedSkills =
    viewed.data
      ?.filter((skill) => !shownElsewhere.has(skill.id))
      .slice(0, SECTION_SIZE) ?? null
  const viewedLoading = viewed.loading || mine.loading || saved.loading
  // Nothing new to show: everything viewed is already in a section below
  const viewedAllShown =
    !viewedLoading && !!viewed.data?.length && viewedSkills?.length === 0

  const recommendedCategory = categories.find(
    (category) => category.id === recommended.data?.categoryId
  )

  const discoverLink = (
    <Link href="/discover" className={linkClass}>
      Discover skills
    </Link>
  )

  return (
    <div className="flex flex-col gap-10">
      <section
        aria-labelledby="welcome-heading"
        className="flex flex-col gap-6 rounded-[20px] bg-secondary p-6 md:p-10"
      >
        <div className="space-y-2">
          <h1
            id="welcome-heading"
            className="text-3xl font-bold break-words md:text-4xl"
          >
            Welcome, {user.username}
          </h1>
          <p className="text-muted-foreground">
            Pick up where you left off, or find something new.
          </p>
        </div>

        <nav aria-label="Quick actions" className="flex flex-wrap gap-2">
          {QUICK_ACTIONS.map(({ href, label, icon: Icon }, index) => (
            <Link
              key={href}
              href={href}
              className={buttonVariants({
                variant: index === 0 ? "default" : "outline",
              })}
            >
              <Icon aria-hidden="true" />
              {label}
            </Link>
          ))}
        </nav>
      </section>

      {!viewedAllShown && (
        <HubSection
          id="recently-viewed"
          title="Recently viewed"
          skills={viewedSkills}
          categories={categories}
          loading={viewedLoading}
          error={viewed.error}
          errorMessage="Your recently viewed skills couldn't be loaded."
          onRetry={viewed.retry}
          emptyMessage="Skills you open will show up here."
          emptyAction={discoverLink}
        />
      )}

      <HubSection
        id="my-skills"
        title="Your recent skills"
        description="Private skills are only visible to you."
        link={
          mine.data && mine.data.total > mine.data.data.length
            ? { href: "/profile", label: "View profile" }
            : undefined
        }
        skills={mine.data?.data ?? null}
        categories={categories}
        loading={mine.loading}
        error={mine.error}
        errorMessage="Your skills couldn't be loaded."
        onRetry={mine.retry}
        emptyMessage="You haven't created any skills yet."
        emptyAction={
          <Link href="/skills/new" className={linkClass}>
            Create your first skill
          </Link>
        }
      />

      <HubSection
        id="saved-skills"
        title="Saved skills"
        link={
          saved.data && saved.data.length > SECTION_SIZE
            ? { href: "/profile", label: "View profile" }
            : undefined
        }
        skills={saved.data ? savedSkills.slice(0, SECTION_SIZE) : null}
        categories={categories}
        loading={saved.loading}
        error={saved.error}
        errorMessage="Your saved skills couldn't be loaded."
        onRetry={saved.retry}
        emptyMessage="Save skills you want to come back to and they'll show up here."
        emptyAction={discoverLink}
      />

      <HubSection
        id="recommended"
        title="Recommended for you"
        description={
          !recommended.data
            ? undefined
            : recommended.data.categoryId === undefined
              ? "New from the community."
              : `New in ${recommendedCategory?.name ?? "a category you use"}, based on skills you saved and created.`
        }
        link={{ href: "/discover", label: "Discover more" }}
        skills={recommended.data?.skills ?? null}
        categories={categories}
        loading={recommended.loading}
        error={recommended.error}
        errorMessage="Recommendations couldn't be loaded."
        onRetry={recommended.retry}
        emptyMessage="No new skills to recommend yet. Check back after the community shares more."
        emptyAction={
          <Link href="/categories" className={linkClass}>
            Browse categories
          </Link>
        }
      />
    </div>
  )
}
