import { Fragment } from "react"
import Link from "next/link"
import type { Skill } from "@/api/skills"
import { CategoryName } from "./CategoryName"

type Props = {
  skill: Skill
  current?: string // last crumb after the skill title, e.g. "forks"
}

// Home / Category / Skill [/ current]
export function SkillBreadcrumb({ skill, current }: Props) {
  const crumbs = [
    { href: "/", label: <>Home</> },
    { href: `/categories/${skill.category_id}`, label: <CategoryName categoryId={skill.category_id} /> },
    { href: `/skills/${skill.id}`, label: <>{skill.title}</> },
  ]
  // the skill itself is the current page unless something comes after it
  const links = current ? crumbs : crumbs.slice(0, -1)
  const last = current ?? skill.title

  return (
    <nav aria-label="Breadcrumb" className="text-sm">
      <ol className="flex flex-wrap items-center gap-1.5">
        {links.map((crumb) => (
          <Fragment key={crumb.href}>
            <li>
              <Link href={crumb.href} className="underline-offset-4 hover:underline">
                {crumb.label}
              </Link>
            </li>
            <li aria-hidden="true">/</li>
          </Fragment>
        ))}
        <li aria-current="page" className="min-w-0 truncate">
          {last}
        </li>
      </ol>
    </nav>
  )
}
