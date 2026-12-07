"use client"

import { useEffect, useState } from "react"
import axios from "axios"
import { getCategories } from "@/api/categories"

// Looks up a category's name. Null until it loads, or if it can't be loaded.
export function useCategoryName(categoryId: number | undefined) {
  const [name, setName] = useState<string | null>(null)

  useEffect(() => {
    if (categoryId === undefined) return
    const controller = new AbortController()
    getCategories({ signal: controller.signal })
      .then((categories) => {
        setName(categories.find((c) => c.id === categoryId)?.name ?? null)
      })
      .catch((err: unknown) => {
        if (axios.isCancel(err)) return
        // Keep the fallback label
      })
    return () => controller.abort()
  }, [categoryId])

  return name
}

type Props = { categoryId: number }

// Category label for a skill. Shows the ID until (or if) the name can't be loaded.
export function CategoryName({ categoryId }: Props) {
  const name = useCategoryName(categoryId)

  return <>{name ?? `Category #${categoryId}`}</>
}
