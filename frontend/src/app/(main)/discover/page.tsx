import { Suspense } from "react"
import { LoadingState } from "@/components/common/LoadingState"
import { SkillDiscovery } from "@/components/skills/SkillDiscovery"

// SkillDiscovery reads the URL query with useSearchParams. Next.js needs a
// Suspense boundary around it to prerender the rest of the page.
export default function DiscoverPage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <SkillDiscovery />
    </Suspense>
  )
}
