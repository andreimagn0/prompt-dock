import { ShieldAlertIcon } from "lucide-react"
import type { SecurityWarning } from "@/lib/securityScanner"
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert"

type Props = {
  warnings: SecurityWarning[]
}

export function SkillSecurityWarnings({ warnings }: Props) {
  if (warnings.length === 0) return null

  return (
    <section
      className="flex flex-col gap-3"
      aria-labelledby="skill-security-heading"
    >
      <div>
        <h2 id="skill-security-heading" className="font-semibold">
          Security review
        </h2>
        <p className="text-sm text-muted-foreground">
          These warnings are automated checks, not a guarantee that content is
          safe.
        </p>
      </div>

      {warnings.map((warning) => (
        <Alert key={warning.id}>
          <ShieldAlertIcon aria-hidden />
          <AlertTitle>{warning.title}</AlertTitle>
          <AlertDescription>{warning.explanation}</AlertDescription>
        </Alert>
      ))}
    </section>
  )
}