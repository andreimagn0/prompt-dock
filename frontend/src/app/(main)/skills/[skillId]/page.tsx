import { notFound } from "next/navigation"
import { SkillDetail } from "@/components/skills/SkillDetail"
import { parseSkillId } from "@/lib/parseSkillId"
import { getSkillPreviewMetadata } from "@/lib/skillPreviewMetadata"

export async function generateMetadata({
  params,
}: PageProps<"/skills/[skillId]">) {
  const { skillId } = await params
  const id = parseSkillId(skillId)
  if (id === null) return { title: "Skill not found | Prompt-Dock", robots: { index: false } }
  return getSkillPreviewMetadata(id)
}

export default async function SkillDetailPage({
  params,
  searchParams,
}: PageProps<"/skills/[skillId]">) {
  const { skillId } = await params
  const { from } = await searchParams
  const id = parseSkillId(skillId)

  if (id === null) notFound()

  // key remounts the client component so the previous skill never flashes
  // while the next one loads
  return <SkillDetail key={id} skillId={id} from={typeof from === "string" ? from : null} />
}
