import Link from "next/link"
import { cn } from "@/lib/utils"
import { ArrowLeftIcon } from "lucide-react"
import { buttonVariants } from "@/components/ui/button"
import { backLinkFor } from "@/lib/backLink"

// Goes back to the page the skill was opened from, or to all skills.
export function BackToSkills({ from }: { from?: string | null }) {
  const { href, label } = backLinkFor(from)

  return (
    <Link href={href} className={cn(buttonVariants({ variant: "ghost" }), "-ml-4")}>
      <ArrowLeftIcon aria-hidden="true" />
      {label}
    </Link>
  )
}
