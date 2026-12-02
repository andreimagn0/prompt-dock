import { notFound } from "next/navigation"
import { SkillForks } from "@/components/skills/SkillForks"
import { parseSkillId } from "@/lib/parseSkillId"

export default async function SkillForksPage({
  params,
}: {
  params: Promise<{ skillId: string }>
}) {
  const { skillId } = await params
  const id = parseSkillId(skillId)

  if (id === null) notFound()

  return <SkillForks key={id} skillId={id} />
}
