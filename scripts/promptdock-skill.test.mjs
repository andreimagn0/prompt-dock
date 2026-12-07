import assert from "node:assert/strict"
import { mkdtemp, readFile, rm } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import test from "node:test"
import { exportSkill, installCommand, installSkill, installTarget, skillFile, slugify } from "./promptdock-skill.mjs"

const skill = {
  title: "Research & Summarize",
  description: "Summarizes trusted sources",
  content: "Use {{topic}} and cite sources.",
  current_version: 4,
  is_public: true,
}

test("exports portable metadata and provider commands with the stable version URL", () => {
  const file = skillFile(skill, "codex", "https://prompt-dock.example/skills/42")
  assert.match(file, /version: 4/)
  assert.match(file, /provider: "codex"/)
  assert.match(file, /source: "https:\/\/prompt-dock.example\/skills\/42"/)
  assert.match(file, /Use \{\{topic\}\} and cite sources\./)
  assert.doesNotMatch(file, /user_id|email|PRIVATE/)
  assert.match(installCommand("cursor", "https://api.example/v1", "https://prompt-dock.example/skills/42"), /--provider cursor/)
})

test("chooses provider-specific targets and safe title slugs", () => {
  assert.equal(slugify("Research & Summarize"), "research-summarize")
  assert.equal(path.basename(installTarget("claude", skill, "/tmp/home")), "SKILL.md")
  assert.equal(path.basename(installTarget("cursor", skill, "/tmp/home")), "research-summarize.mdc")
  assert.throws(() => slugify("🔥"), /safe file name/)
})

test("downloads a public skill, writes its provider file and rejects private skills", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "promptdock-installer-"))
  try {
    let requested = ""
    const target = await installSkill({
      apiBase: "https://api.example/v1/",
      skillUrl: "https://prompt-dock.example/skills/42",
      provider: "claude",
      directory,
      fetcher: async (url) => {
        requested = url
        return { ok: true, json: async () => skill }
      },
    })
    assert.equal(requested, "https://api.example/v1/skills/42")
    assert.match(await readFile(target, "utf8"), /Research & Summarize/)
    await assert.rejects(installSkill({
      apiBase: "https://api.example/v1",
      skillUrl: "https://prompt-dock.example/skills/42",
      provider: "codex",
      directory,
      fetcher: async () => ({ ok: true, json: async () => ({ ...skill, is_public: false }) }),
    }), /Only public skills/)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test("exports a downloadable versioned Markdown file and points to the selected provider", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "promptdock-export-"))
  try {
    const target = await exportSkill({
      apiBase: "https://api.example/v1",
      skillUrl: "https://prompt-dock.example/skills/42",
      provider: "cursor",
      outputPath: path.join(directory, "downloads", "research.mdc"),
      fetcher: async () => ({ ok: true, json: async () => skill }),
    })
    const file = await readFile(target, "utf8")
    assert.match(file, /version: 4/)
    assert.match(file, /provider: "cursor"/)
    assert.match(installCommand("cursor", "https://api.example/v1", "https://prompt-dock.example/skills/42"), /--provider cursor/)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})
