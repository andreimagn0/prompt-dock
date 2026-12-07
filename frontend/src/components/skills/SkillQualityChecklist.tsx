import { CircleCheckIcon, CircleIcon } from "lucide-react"
import type { QualityCheck, QualityLevel } from "@/lib/skillQuality"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

const GROUPS: { level: QualityLevel; heading: string }[] = [
  { level: "required", heading: "Required" },
  { level: "recommended", heading: "Recommended" },
  { level: "optional", heading: "Optional" },
]

type Props = { checks: QualityCheck[] }

function summarize(checks: QualityCheck[]): string {
  const required = checks.filter((check) => check.level === "required")
  const recommended = checks.filter((check) => check.level === "recommended")
  const missingRequired = required.filter((check) => !check.passed).length
  const metRecommended = recommended.filter((check) => check.passed).length

  const requiredText =
    missingRequired === 0
      ? "All required fields are filled in."
      : `${missingRequired} required ${missingRequired === 1 ? "field is" : "fields are"} missing.`
  return `${requiredText} ${metRecommended} of ${recommended.length} recommendations met.`
}

// Live feedback on the skill form. Required items mirror the form's own
// validation; recommendations and optional items are advice only.
export function SkillQualityChecklist({ checks }: Props) {
  return (
    <Card size="sm" role="region" aria-labelledby="skill-quality-heading">
      <CardHeader>
        <CardTitle>
          <h2 id="skill-quality-heading">Quality checklist</h2>
        </CardTitle>
        <CardDescription aria-live="polite">
          {summarize(checks)}
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {GROUPS.map(({ level, heading }) => {
          const items = checks.filter((check) => check.level === level)
          if (items.length === 0) return null
          const headingId = `skill-quality-${level}`

          return (
            <div key={level} className="flex flex-col gap-2">
              <h3
                id={headingId}
                className="text-xs font-medium tracking-wide text-muted-foreground uppercase"
              >
                {heading}
              </h3>
              <ul aria-labelledby={headingId} className="flex flex-col gap-2">
                {items.map((check) => (
                  <li
                    key={check.id}
                    data-passed={check.passed}
                    className="flex items-start gap-2"
                  >
                    {check.passed ? (
                      <CircleCheckIcon
                        aria-hidden
                        className="mt-0.5 size-4 shrink-0 text-primary"
                      />
                    ) : (
                      <CircleIcon
                        aria-hidden
                        className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                      />
                    )}
                    <div className="flex flex-col gap-0.5">
                      <p className="font-medium">
                        {check.label}
                        <span className="sr-only">
                          {check.passed ? " (done)" : " (not yet)"}
                        </span>
                      </p>
                      {(!check.passed || check.level === "optional") && (
                        <p className="text-muted-foreground">{check.hint}</p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
      </CardContent>
    </Card>
  )
}
