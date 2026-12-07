"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { GitForkIcon } from "lucide-react"
import { getForks, type ForkedSkill } from "@/api/community"
import type { Skill } from "@/api/skills"

type Node = {
  id: number
  title: string
  username: string
  version: number
  isPublic: boolean
  children: Node[]
}

function skillNode(skill: Pick<Skill, "id" | "title" | "current_version" | "is_public"> & { author: { username: string } }): Node {
  return { id: skill.id, title: skill.title, username: skill.author.username, version: skill.current_version, isPublic: skill.is_public, children: [] }
}

function forkNode(skill: ForkedSkill): Node {
  return { id: skill.id, title: skill.title, username: skill.author.username, version: skill.current_version, isPublic: skill.is_public, children: [] }
}

function RemixNode({ node, order }: { node: Node; order: number }) {
  return (
    <li className="min-w-0" style={{ animationDelay: `${Math.min(order * 35, 400)}ms` }}>
      <article className="animate-remix-node rounded-lg border bg-card p-3 shadow-sm transition-shadow hover:shadow-md">
        <Link href={`/skills/${node.id}`} className="font-semibold underline-offset-4 hover:underline">{node.title}</Link>
        <p className="mt-1 text-xs text-muted-foreground">by @{node.username} · version {node.version} · {node.isPublic ? "Public" : "Private"}</p>
      </article>
      {node.children.length > 0 && (
        <ul aria-label={`Forks of ${node.title}`} className="mt-3 ml-4 space-y-3 border-l-2 border-primary/30 pl-4 sm:ml-8 sm:pl-6">
          {node.children.map((child, index) => <RemixNode key={child.id} node={child} order={order + index + 1} />)}
        </ul>
      )}
    </li>
  )
}

export function SkillRemixGraph({ skill, directForks }: { skill: Skill; directForks: ForkedSkill[] }) {
  const [root, setRoot] = useState<Node>(() => skillNode(skill))
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState("")

  useEffect(() => {
    let active = true
    const tree = skillNode(skill)
    const known = new Map<number, Node>([[tree.id, tree]])
    let frontier: Node[] = [tree]
    let remaining = 99
    let depth = 0
    let failed = false

    async function load() {
      while (frontier.length && depth < 5 && remaining > 0) {
        const parents = frontier
        frontier = []
        const results = await Promise.all(parents.map(async (parent) => {
          if (parent.id === tree.id) return directForks
          try { return await getForks(parent.id) } catch { failed = true; return [] }
        }))
        for (let parentIndex = 0; parentIndex < parents.length; parentIndex++) {
          const parent = parents[parentIndex]
          for (const fork of results[parentIndex]) {
            if (known.has(fork.id) || remaining <= 0) continue
            const child = forkNode(fork)
            known.set(child.id, child)
            parent.children.push(child)
            frontier.push(child)
            remaining--
          }
        }
        depth++
      }
      if (!active) return
      setRoot(tree)
      if (failed) setNotice("Some descendants could not be loaded. The visible list is shown below.")
      else if (frontier.length && (depth >= 5 || remaining === 0)) setNotice("Showing the first 100 visible skills, up to five levels deep.")
      setLoading(false)
    }
    void load()
    return () => { active = false }
  }, [skill, directForks])

  return (
    <section className="space-y-4 rounded-xl border bg-muted/30 p-4" aria-labelledby="remix-graph-heading">
      <div className="flex items-center gap-2"><GitForkIcon aria-hidden="true" className="size-5" /><h2 id="remix-graph-heading" className="text-lg font-semibold">Skill remix graph</h2></div>
      <p className="text-sm text-muted-foreground">Follow the visible fork lineage. Select a skill to open its detail page. The nested list remains usable with a keyboard and on small screens.</p>
      {loading ? <p role="status" className="text-sm text-muted-foreground">Loading visible descendants...</p> : (
        <ul aria-label="Skill remix lineage" className="space-y-3"><RemixNode node={root} order={0} /></ul>
      )}
      {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
    </section>
  )
}
