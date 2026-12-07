import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { pathToFileURL } from "node:url"

const providers = {
  claude: { directory: ".claude/skills", filename: "SKILL.md" },
  cursor: { directory: ".cursor/rules", filename: "{{slug}}.mdc" },
  codex: { directory: ".codex/skills", filename: "SKILL.md" },
}

export function slugify(title) {
  const slug = title.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60)
  if (!slug) throw new Error("The skill title cannot be converted to a safe file name.")
  return slug
}

export function skillFile(skill, provider, sourceUrl) {
  if (!providers[provider]) throw new Error(`Unsupported provider: ${provider}`)
  if (skill.is_public !== true) throw new Error("Only public skills can be exported.")
  if (!skill.title || !skill.description || !skill.content || !Number.isInteger(skill.current_version)) {
    throw new Error("The skill response is missing required export fields.")
  }
  const metadata = {
    name: slugify(skill.title),
    title: skill.title,
    description: skill.description,
    source: sourceUrl,
    version: skill.current_version,
    provider,
  }
  return `---\n${Object.entries(metadata).map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join("\n")}\n---\n\n${skill.content.trim()}\n`
}

export function installTarget(provider, skill, directory) {
  const config = providers[provider]
  if (!config) throw new Error(`Unsupported provider: ${provider}`)
  const slug = slugify(skill.title)
  const relative = config.filename.replace("{{slug}}", slug)
  return path.join(directory, config.directory, ...(provider === "cursor" ? [relative] : [slug, relative]))
}

export function installCommand(provider, apiBase, skillUrl) {
  if (!providers[provider]) throw new Error(`Unsupported provider: ${provider}`)
  return `node scripts/promptdock-skill.mjs install --api-base ${JSON.stringify(apiBase)} --skill-url ${JSON.stringify(skillUrl)} --provider ${provider} --dir .`
}

export async function installSkill({ apiBase, skillUrl, provider, directory, fetcher = fetch }) {
  const parsed = new URL(skillUrl)
  const match = parsed.pathname.match(/^\/skills\/(\d+)\/?$/)
  if (!match) throw new Error("Use a public Prompt-Dock skill URL such as https://prompt-dock.example/skills/42.")
  const response = await fetcher(`${apiBase.replace(/\/$/, "")}/skills/${match[1]}`)
  if (!response.ok) throw new Error(`Skill download failed (${response.status}).`)
  const skill = await response.json()
  const target = installTarget(provider, skill, directory)
  const content = skillFile(skill, provider, parsed.href)
  await mkdir(path.dirname(target), { recursive: true })
  await writeFile(target, content, "utf8")
  return target
}

function options(args) {
  const result = {}
  for (let index = 0; index < args.length; index += 2) {
    const key = args[index]
    if (!key.startsWith("--") || !args[index + 1]) throw new Error("Options must use --name value pairs.")
    result[key.slice(2)] = args[index + 1]
  }
  return result
}

async function main(args) {
  const [action, ...rest] = args
  if (action !== "install") throw new Error("Usage: node scripts/promptdock-skill.mjs install --api-base URL --skill-url URL --provider claude|cursor|codex [--dir PATH]")
  const input = options(rest)
  for (const required of ["api-base", "skill-url", "provider"]) {
    if (!input[required]) throw new Error(`Missing --${required}.`)
  }
  const target = await installSkill({
    apiBase: input["api-base"],
    skillUrl: input["skill-url"],
    provider: input.provider,
    directory: path.resolve(input.dir ?? "."),
  })
  console.log(`Installed skill file: ${target}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
}
