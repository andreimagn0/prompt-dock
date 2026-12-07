"use client"

import { useState } from "react"
import { findVariables, applyPromptVariables } from "@/lib/promptVariables"
import { Button } from "@/components/ui/button"

export function SkillPromptComparison({
  leftTitle,
  leftContent,
  rightTitle,
  rightContent,
}: {
  leftTitle: string
  leftContent: string
  rightTitle: string
  rightContent: string
}) {
  const [values, setValues] = useState<Record<string, string>>({})
  const [message, setMessage] = useState("")
  const names = new Set([...findVariables(leftContent), ...findVariables(rightContent)])
  const leftResult = applyPromptVariables(leftContent, values)
  const rightResult = applyPromptVariables(rightContent, values)
  const changed = leftResult !== rightResult

  async function copy(value: string, title: string) {
    try {
      await navigator.clipboard.writeText(value)
      setMessage(`${title} copied.`)
    } catch {
      setMessage("Clipboard access failed. Please copy the result manually.")
    }
  }

  return (
    <section className="space-y-3" aria-label="Side-by-side skill testing">
      {names.size > 0 && <fieldset className="space-y-2 rounded-lg border p-3">
        <legend className="px-1 text-sm font-medium">Same sample input for both skills</legend>
        <div className="grid gap-3 sm:grid-cols-2">{[...names].map((name) => <label key={name} className="space-y-1 text-sm"><span>{name}</span><input className="h-9 w-full rounded-md border bg-background px-3" value={values[name] ?? ""} onChange={(event) => setValues((previous) => ({ ...previous, [name]: event.target.value }))} /></label>)}</div>
      </fieldset>}
      <div className="grid gap-4 sm:grid-cols-2" aria-label="Completed prompt comparison">
        {([{ title: leftTitle, value: leftResult }, { title: rightTitle, value: rightResult }]).map((result, index) => <section key={`${result.title}-${index}`} className="min-w-0 space-y-2 rounded-lg border p-3" aria-label={`Completed ${result.title}`}>
          <h3 className="font-semibold">Completed {result.title}</h3>
          <pre className={`max-h-80 overflow-auto whitespace-pre-wrap break-words rounded p-3 text-sm ${changed ? "bg-amber-100 text-foreground dark:bg-amber-950" : "bg-muted"}`}>{result.value}</pre>
          <Button type="button" variant="outline" size="sm" onClick={() => void copy(result.value, result.title)}>Copy result</Button>
        </section>)}
      </div>
      <p className="sr-only" role="status" aria-live="polite">{message}</p>
    </section>
  )
}
