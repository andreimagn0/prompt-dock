import Link from "next/link"
import { cn } from "@/lib/utils"
import { ArrowLeftIcon } from "lucide-react"
import { buttonVariants } from "@/components/ui/button"

export function BackToSkills() {
  return (
    <Link href="/discover" className={cn(buttonVariants({ variant: "ghost" }), "-ml-4")}>
      <ArrowLeftIcon aria-hidden="true" />
      All skills
    </Link>
  )
}
