"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { ArrowDownIcon, CopyIcon, SaveIcon, Trash2Icon, WorkflowIcon } from "lucide-react"
import { getMySkills } from "@/api/users"
import { getSkills, type Skill } from "@/api/skills"
import { createWorkflow, getWorkflows, updateWorkflow, type Workflow, type WorkflowStep } from "@/api/workflows"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"

export function WorkflowComposer() {
  const [skills, setSkills] = useState<Skill[]>([])
  const [workflows, setWorkflows] = useState<Workflow[]>([])
  const [workflowId, setWorkflowId] = useState<number | null>(null)
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [steps, setSteps] = useState<WorkflowStep[]>([])
  const [message, setMessage] = useState("")
  const [loading, setLoading] = useState(true)
  const [pending, setPending] = useState(false)

  useEffect(() => {
    let active = true
    Promise.all([getMySkills({ limit: 100 }), getSkills({ limit: 100 }), getWorkflows()])
      .then(([owned, publicSkills, savedWorkflows]) => {
        if (!active) return
        const byId = new Map<number, Skill>()
        ;[...owned.data, ...publicSkills.data].forEach((skill) => byId.set(skill.id, skill))
        setSkills([...byId.values()])
        setWorkflows(savedWorkflows)
      })
      .catch(() => { if (active) setMessage("Unable to load skills or workflows.") })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const skillById = useMemo(() => new Map(skills.map((skill) => [skill.id, skill])), [skills])

  function openWorkflow(id: number) {
    const workflow = workflows.find((item) => item.id === id)
    if (!workflow) return
    setWorkflowId(id)
    setTitle(workflow.title)
    setDescription(workflow.description)
    setSteps(workflow.steps)
    setMessage("")
  }

  function addStep(skillId: number) {
    const skill = skillById.get(skillId)
    if (!skill || steps.some((step) => step.skill_id === skillId)) return
    setSteps((current) => [...current, { skill_id: skillId, name: skill.title }])
  }

  function moveStep(index: number, offset: number) {
    const destination = index + offset
    if (destination < 0 || destination >= steps.length) return
    setSteps((current) => {
      const next = [...current]
      ;[next[index], next[destination]] = [next[destination], next[index]]
      return next
    })
  }

  async function save() {
    if (!title.trim() || pending) return
    setPending(true)
    setMessage("")
    const data = { title: title.trim(), description: description.trim(), steps }
    try {
      const result = workflowId ? await updateWorkflow(workflowId, data) : await createWorkflow(data)
      setWorkflowId(result.id)
      setWorkflows((current) => [result, ...current.filter((workflow) => workflow.id !== result.id)])
      setMessage("Workflow saved.")
    } catch {
      setMessage("Unable to save the workflow. Check that each included skill is still available.")
    } finally {
      setPending(false)
    }
  }

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value)
      setMessage("Workflow copied.")
    } catch {
      setMessage("Clipboard access failed. Please copy the workflow manually.")
    }
  }

  const workflowText = steps.map((step, index) => {
    const skill = skillById.get(step.skill_id)
    return `${index + 1}. ${step.name}\n${skill?.content ?? "[Skill unavailable]"}`
  }).join("\n\n")

  if (loading) return <p role="status">Loading your workflows…</p>

  return (
    <main className="space-y-6" aria-labelledby="workflow-heading">
      <header className="space-y-2">
        <h1 id="workflow-heading" className="text-3xl font-bold">Skill workflows</h1>
        <p className="text-muted-foreground">Create a private sequence from public skills and your own skills.</p>
      </header>
      <section className="space-y-3 rounded-xl border bg-card p-4" aria-label="Saved workflows">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Your workflows</h2>
          <Button type="button" variant="outline" onClick={() => { setWorkflowId(null); setTitle(""); setDescription(""); setSteps([]); setMessage("") }}>New workflow</Button>
        </div>
        {workflows.length === 0 ? <p className="text-sm text-muted-foreground">No workflows saved yet.</p> : (
          <ul className="flex flex-wrap gap-2">{workflows.map((workflow) => <li key={workflow.id}><Button type="button" variant={workflow.id === workflowId ? "secondary" : "outline"} onClick={() => openWorkflow(workflow.id)}>{workflow.title}</Button></li>)}</ul>
        )}
      </section>
      <section className="space-y-4 rounded-xl border bg-card p-4" aria-label="Workflow editor">
        <label className="block space-y-1"><span className="text-sm font-medium">Title</span><Input value={title} maxLength={100} onChange={(event) => setTitle(event.target.value)} /></label>
        <label className="block space-y-1"><span className="text-sm font-medium">Description</span><Textarea value={description} maxLength={2000} onChange={(event) => setDescription(event.target.value)} /></label>
        <label className="block max-w-xl space-y-1"><span className="text-sm font-medium">Add a skill</span><select aria-label="Add a skill" className="h-10 w-full rounded-md border bg-background px-3" value="" onChange={(event) => addStep(Number(event.target.value))}><option value="" disabled>Choose a skill…</option>{skills.filter((skill) => !steps.some((step) => step.skill_id === skill.id)).map((skill) => <option key={skill.id} value={skill.id}>{skill.title}</option>)}</select></label>
        {steps.length === 0 ? <p className="text-sm text-muted-foreground">Add skills to build your sequence.</p> : (
          <ol aria-label="Ordered workflow steps">{steps.map((step, index) => {
            const skill = skillById.get(step.skill_id)
            return <li key={step.skill_id}>
              {index > 0 && <ArrowDownIcon data-slot="step-arrow" aria-hidden="true" className="mx-auto my-1 size-5 text-muted-foreground" />}
              <div className="flex min-w-0 flex-wrap items-center gap-2 rounded-lg border p-3">
              <span className="w-8 shrink-0 font-semibold" aria-label={`Step ${index + 1}`}>{index + 1}.</span>
              <Input aria-label={`Step ${index + 1} name`} className="min-w-32 flex-1" value={step.name} onChange={(event) => setSteps((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, name: event.target.value } : item))} />
              {skill ? <Link href={`/skills/${skill.id}`} className="max-w-full truncate text-sm underline">{skill.title}</Link> : <span className="text-sm text-muted-foreground">Skill unavailable</span>}
              <Button type="button" variant="outline" size="icon-sm" aria-label={`Move step ${index + 1} up`} onClick={() => moveStep(index, -1)} disabled={index === 0}>↑</Button>
              <Button type="button" variant="outline" size="icon-sm" aria-label={`Move step ${index + 1} down`} onClick={() => moveStep(index, 1)} disabled={index === steps.length - 1}>↓</Button>
              <Button type="button" variant="outline" size="icon-sm" aria-label={`Remove step ${index + 1}`} onClick={() => setSteps((current) => current.filter((_, itemIndex) => itemIndex !== index))}><Trash2Icon aria-hidden="true" /></Button>
              <Button type="button" variant="outline" size="sm" onClick={() => skill && void copy(skill.content)} disabled={!skill}><CopyIcon aria-hidden="true" /> Copy step</Button>
              </div>
            </li>
          })}</ol>
        )}
        <div className="flex flex-wrap gap-2"><Button type="button" onClick={() => void save()} disabled={!title.trim() || pending}><SaveIcon aria-hidden="true" />{pending ? "Saving…" : "Save workflow"}</Button><Button type="button" variant="outline" onClick={() => void copy(workflowText)} disabled={!steps.length}><CopyIcon aria-hidden="true" /> Copy full workflow</Button></div>
        <p role="status" aria-live="polite" className="text-sm text-muted-foreground">{message}</p>
      </section>
      <section aria-labelledby="diagrams-soon-heading" className="flex min-h-72 flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-muted-foreground/30 bg-muted/40 p-8 text-center">
        <WorkflowIcon aria-hidden="true" className="size-12 text-muted-foreground" />
        <h2 id="diagrams-soon-heading" className="text-xl font-semibold">Dynamic diagrams coming soon</h2>
        <p className="max-w-md text-muted-foreground">See your workflow as an interactive diagram with branching steps.</p>
      </section>
    </main>
  )
}
