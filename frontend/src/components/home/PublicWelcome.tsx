"use client"

import Link from "next/link"
import { getCategories } from "@/api/categories"
import { getSkills } from "@/api/skills"
import { buttonVariants } from "@/components/ui/button"
import { useAsyncData } from "@/hooks/useAsyncData"
import { HubSection } from "./HubSection"

const LATEST_COUNT = 6

const loadLatest = () => getSkills({ sort: "newest", limit: LATEST_COUNT })
const loadCategories = () => getCategories()

// Home page for visitors who aren't logged in
export function PublicWelcome() {
  const latest = useAsyncData(loadLatest)
  const categories = useAsyncData(loadCategories).data ?? []

  return (
    <div className="flex flex-col gap-10">
      <section
        aria-labelledby="welcome-heading"
        className="flex flex-col gap-6 rounded-[20px] bg-secondary p-6 md:p-12"
      >
        <div className="max-w-2xl space-y-3">
          <h1 id="welcome-heading" className="text-3xl font-bold md:text-5xl">
            Find, share, and remix AI skills
          </h1>
          <p className="text-muted-foreground md:text-lg">
            Prompt-Dock is a shared library of prompts and AI skills. Browse
            what the community has built, or sign up to save, rate, fork, and
            publish your own.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link href="/register" className={buttonVariants()}>
            Create an account
          </Link>
          <Link
            href="/discover"
            className={buttonVariants({ variant: "outline" })}
          >
            Browse skills
          </Link>
          <Link
            href="/categories"
            className={buttonVariants({ variant: "outline" })}
          >
            Browse categories
          </Link>
        </div>
      </section>

      <HubSection
        id="latest-skills"
        title="Latest skills"
        link={{ href: "/discover", label: "Discover all skills" }}
        skills={latest.data?.data ?? null}
        categories={categories}
        loading={latest.loading}
        error={latest.error}
        errorMessage="The latest skills couldn't be loaded."
        onRetry={latest.retry}
        emptyMessage="No public skills have been shared yet."
        emptyAction={
          <Link
            href="/register"
            className="text-primary underline-offset-4 hover:underline"
          >
            Sign up to share the first one
          </Link>
        }
      />
    </div>
  )
}
