"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { CopyIcon, SaveIcon, Trash2Icon } from "lucide-react"
import { getMySkills } from "@/api/users"
import { useAuth } from "@/context/AuthContext"
import { getSkills, type Skill } from "@/api/skills"
import { createWorkspace, getWorkspaces, updateWorkspace, type Workspace } from "@/api/workspaces"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"

export function PersonalWorkspace() {
  const { user } = useAuth()
  const [skills, setSkills] = useState<Skill[]>([])
  const [workspaces, setWorkspaces] = useState<Workspace[]>([])
  const [workspaceId, setWorkspaceId] = useState<number | null>(null)
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [skillIds, setSkillIds] = useState<number[]>([])
  const [message, setMessage] = useState("")
  const [loading, setLoading] = useState(true)
  const [pending, setPending] = useState(false)

  useEffect(() => {
    let active = true
    Promise.all([getMySkills({ limit: 100 }), getSkills({ limit: 100 }), getWorkspaces()])
      .then(([owned, publicSkills, boards]) => {
        if (!active) return
        const skillsById = new Map<number, Skill>()
        ;[...owned.data, ...publicSkills.data].forEach((skill) => skillsById.set(skill.id, skill))
        setSkills([...skillsById.values()])
        setWorkspaces(boards)
      })
      .catch(() => { if (active) setMessage("Unable to load your workspace.") })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const skillById = useMemo(() => new Map(skills.map((skill) => [skill.id, skill])), [skills])

  function openWorkspace(id: number) {
    const workspace = workspaces.find((item) => item.id === id)
    if (!workspace) return
    setWorkspaceId(id)
    setTitle(workspace.title)
    setDescription(workspace.description)
    setSkillIds(workspace.skill_ids)
    setMessage("")
  }

  function move(index: number, offset: number) {
    const destination = index + offset
    if (destination < 0 || destination >= skillIds.length) return
    setSkillIds((current) => {
      const next = [...current]
      ;[next[index], next[destination]] = [next[destination], next[index]]
      return next
    })
  }

  async function save() {
    if (!title.trim() || pending) return
    setPending(true)
    try {
      const data = { title: title.trim(), description: description.trim(), skill_ids: skillIds }
      const saved = workspaceId ? await updateWorkspace(workspaceId, data) : await createWorkspace(data)
      setWorkspaceId(saved.id)
      setWorkspaces((items) => [saved, ...items.filter((item) => item.id !== saved.id)])
      setMessage("Workspace saved.")
    } catch {
      setMessage("Unable to save this workspace. Check that each pinned skill is still available.")
    } finally {
      setPending(false)
    }
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      setMessage("Skill copied.")
    } catch {
      setMessage("Clipboard access failed. Please copy the skill manually.")
    }
  }

  if (loading) return <p role="status">Loading your workspaces…</p>

  return (
    <main className="space-y-6" aria-labelledby="workspace-heading">
      <header className="space-y-2"><h1 id="workspace-heading" className="text-3xl font-bold">Personal workspace</h1><p className="text-muted-foreground">Arrange private boards of skills by project or goal. Removing a pin keeps its skill in your library.</p></header>
      <section className="space-y-3 rounded-xl border bg-card p-4" aria-label="Your workspaces">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Boards</h2><Button type="button" variant="outline" onClick={() => { setWorkspaceId(null); setTitle(""); setDescription(""); setSkillIds([]); setMessage("") }}>New board</Button></div>
        {workspaces.length ? <ul className="flex flex-wrap gap-2">{workspaces.map((workspace) => <li key={workspace.id}><Button type="button" variant={workspace.id === workspaceId ? "secondary" : "outline"} onClick={() => openWorkspace(workspace.id)}>{workspace.title}</Button></li>)}</ul> : <p className="text-sm text-muted-foreground">Create your first private board.</p>}
      </section>
      <section className="space-y-4 rounded-xl border bg-card p-4" aria-label="Workspace editor">
        <label className="block space-y-1"><span className="text-sm font-medium">Board name</span><Input value={title} maxLength={100} onChange={(event) => setTitle(event.target.value)} /></label>
        <label className="block space-y-1"><span className="text-sm font-medium">Description</span><Textarea value={description} maxLength={2000} onChange={(event) => setDescription(event.target.value)} /></label>
        <label className="block max-w-xl space-y-1"><span className="text-sm font-medium">Pin a skill</span><select aria-label="Pin a skill" className="h-10 w-full rounded-md border bg-background px-3" value="" onChange={(event) => setSkillIds((ids) => [...ids, Number(event.target.value)])}><option value="" disabled>Choose a skill…</option>{skills.filter((skill) => !skillIds.includes(skill.id)).map((skill) => <option key={skill.id} value={skill.id}>{skill.title}</option>)}</select></label>
        {!skillIds.length ? <p className="text-sm text-muted-foreground">No skills pinned to this board.</p> : <ol aria-label="Pinned skills" className="space-y-3">{skillIds.map((id, index) => {
          const skill = skillById.get(id)
          return <li key={id} className="flex min-w-0 flex-wrap items-center gap-2 rounded-lg border p-3"><span className="w-8 shrink-0 font-semibold" aria-label={`Pinned skill ${index + 1}`}>{index + 1}.</span>{skill ? <><div className="min-w-32 flex-1"><Link href={`/skills/${id}`} className="font-medium underline">{skill.title}</Link><p className="line-clamp-2 text-sm text-muted-foreground">{skill.description}</p></div><Button nativeButton={false} variant="outline" size="sm" render={<Link href={`/skills/${id}`} />}>Open</Button>{skill.user_id === user?.id && <Button nativeButton={false} variant="outline" size="sm" render={<Link href={`/skills/${id}/edit`} />}>Edit</Button>}<Button type="button" variant="outline" size="sm" onClick={() => void copy(skill.content)}><CopyIcon aria-hidden="true" /> Copy</Button></> : <span className="flex-1 text-sm text-muted-foreground">Skill is unavailable</span>}<Button type="button" variant="outline" size="icon-sm" aria-label={`Move pinned skill ${index + 1} up`} onClick={() => move(index, -1)} disabled={index === 0}>↑</Button><Button type="button" variant="outline" size="icon-sm" aria-label={`Move pinned skill ${index + 1} down`} onClick={() => move(index, 1)} disabled={index === skillIds.length - 1}>↓</Button><Button type="button" variant="outline" size="icon-sm" aria-label={`Remove pinned skill ${index + 1}`} onClick={() => setSkillIds((ids) => ids.filter((item) => item !== id))}><Trash2Icon aria-hidden="true" /></Button></li>
        })}</ol>}
        <Button type="button" onClick={() => void save()} disabled={!title.trim() || pending}><SaveIcon aria-hidden="true" />{pending ? "Saving…" : "Save workspace"}</Button>
        <p role="status" aria-live="polite" className="text-sm text-muted-foreground">{message}</p>
      </section>
    </main>
  )
}
