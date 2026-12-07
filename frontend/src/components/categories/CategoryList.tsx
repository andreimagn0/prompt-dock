"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import axios from "axios"
import { getCategories, type Category } from "@/api/categories"
import { EmptyState } from "@/components/common/EmptyState"
import { ErrorState } from "@/components/common/ErrorState"
import { LoadingState } from "@/components/common/LoadingState"
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { categoryColor } from "@/lib/categoryColor"
import { categoryIcon } from "@/lib/categoryIcon"
import { cn } from "@/lib/utils"

export function CategoryList() {
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()

    getCategories({ signal: controller.signal })
      .then((data) => {
        setCategories(data)
        setLoading(false)
      })
      .catch((err: unknown) => {
        if (axios.isCancel(err)) return
        setError(true)
        setLoading(false)
      })

    return () => controller.abort()
  }, [attempt])

  function retry() {
    setLoading(true)
    setError(false)
    setAttempt((n) => n + 1)
  }

  return (
    <section className="space-y-6" aria-labelledby="categories-heading">
      <h1 id="categories-heading" className="text-2xl font-semibold">
        Categories
      </h1>

      <div aria-live="polite" aria-busy={loading}>
        {loading && <LoadingState />}

        {!loading && error && (
          <ErrorState
            message="Categories couldn't be loaded. Please try again."
            onRetry={retry}
          />
        )}

        {!loading && !error && categories.length === 0 && (
          <EmptyState message="No categories are available yet." />
        )}

        {!loading && !error && categories.length > 0 && (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((category) => {
              const color = categoryColor(category.id, category.name)
              const Icon = categoryIcon(category.name)

              return (
                <li key={category.id}>
                  <Link
                    href={`/categories/${category.id}`}
                    className="group block h-full rounded-[20px] outline-none focus-visible:ring-3 focus-visible:ring-ring"
                  >
                    <Card
                      className={cn(
                        "h-full ring-[1.5px] transition-[transform,box-shadow] duration-200 ease-out group-hover:-translate-y-0.5 group-hover:shadow-[0_14px_28px_-14px_rgb(34_38_58/0.3)] motion-reduce:transition-none motion-reduce:group-hover:translate-y-0",
                        color.bg,
                        color.ring,
                        "dark:bg-card dark:text-card-foreground"
                      )}
                    >
                      <CardHeader className="gap-3">
                        <span className={cn("flex size-11 items-center justify-center rounded-lg bg-white/70 dark:bg-transparent dark:ring-[1.5px]", color.ring)}>
                          <Icon className="size-5" aria-hidden="true" />
                        </span>
                        <CardTitle>
                          <h2>{category.name}</h2>
                        </CardTitle>
                        {category.description && (
                          <CardDescription className="line-clamp-3 text-[#22263a]/75 dark:text-muted-foreground">
                            {category.description}
                          </CardDescription>
                        )}
                      </CardHeader>
                    </Card>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}
