import { cn } from "@/lib/utils"
import Link from "next/link"
import { ArrowLeftIcon } from "lucide-react"
import { buttonVariants } from "@/components/ui/button"

export function BackToCategories() {
  return (
    <Link href="/categories" className={cn(buttonVariants({ variant: "ghost" }), "-ml-4")}>
      <ArrowLeftIcon aria-hidden="true" />
      All categories
    </Link>
  )
}
