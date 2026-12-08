"use client"

import { useEffect, useState } from "react"
import Image from "next/image"
import QRCode from "qrcode"
import { toast } from "sonner"
import { CopyIcon, DownloadIcon, Share2Icon } from "lucide-react"
import type { Skill } from "@/api/skills"
import { Button } from "@/components/ui/button"

export function SkillShareCard({ skill, categoryName }: { skill: Skill; categoryName: string | null }) {
  const [qr, setQr] = useState("")
  const [message, setMessage] = useState("")

  useEffect(() => {
    if (!skill.is_public) return
    const value = shareUrl(skill.id)
    QRCode.toDataURL(value, { width: 256, margin: 1, errorCorrectionLevel: "M" })
      .then(setQr)
      .catch(() => setMessage("Unable to create a QR code for this link."))
  }, [skill.id, skill.is_public])

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl(skill.id))
      setMessage("Link copied.")
    } catch {
      setMessage("Clipboard access failed. Please copy the address from your browser.")
    }
  }

  async function copySkill() {
    try {
      await navigator.clipboard.writeText(skill.content)
      toast.success("Skill copied")
    } catch {
      toast.error("Couldn't copy. Please copy it manually.")
    }
  }

  async function share() {
    if (!navigator.share) return copyLink()
    try {
      await navigator.share({ title: skill.title, text: skill.description, url: shareUrl(skill.id) })
    } catch (error) {
      if (error instanceof Error && error.name !== "AbortError") toast.error("Couldn't share this skill.")
    }
  }

  async function downloadCard() {
    if (!qr) return
    try {
      const image = new window.Image()
      image.src = qr
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve()
        image.onerror = () => reject(new Error("QR image could not be loaded"))
      })
      const canvas = document.createElement("canvas")
      canvas.width = 1200
      canvas.height = 675
      const context = canvas.getContext("2d")
      if (!context) throw new Error("Canvas unavailable")
      const gradient = context.createLinearGradient(0, 0, 1200, 675)
      gradient.addColorStop(0, "#f0e9ff")
      gradient.addColorStop(1, "#e5f7f0")
      context.fillStyle = gradient
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.fillStyle = "#211a32"
      context.font = "700 26px sans-serif"
      context.fillText("PROMPT-DOCK", 64, 70)
      context.font = "700 52px sans-serif"
      const titleLines = wrapText(context, skill.title, 740)
      titleLines.slice(0, 2).forEach((line, index) => context.fillText(line, 64, 160 + index * 62))
      context.font = "24px sans-serif"
      context.fillStyle = "#514962"
      const author = `by @${skill.author.username} · ${categoryName ?? `Category #${skill.category_id}`}`
      context.fillText(author.slice(0, 64), 64, 315)
      const descriptionLines = wrapText(context, skill.description, 740)
      descriptionLines.slice(0, 4).forEach((line, index) => context.fillText(line, 64, 370 + index * 38))
      context.drawImage(image, 900, 408, 230, 230)
      context.font = "18px sans-serif"
      context.fillText("Scan to open this public skill", 854, 660)
      const anchor = document.createElement("a")
      anchor.download = `${slug(skill.title)}-prompt-dock.png`
      anchor.href = canvas.toDataURL("image/png")
      anchor.click()
      setMessage("Skill card downloaded.")
    } catch {
      setMessage("Unable to download the card in this browser.")
    }
  }

  if (!skill.is_public) return null

  return (
    <section className="space-y-3 rounded-xl border bg-card p-4" aria-labelledby="share-skill-heading">
      <h2 id="share-skill-heading" className="font-semibold">Share this skill</h2>
      <div className="flex flex-col gap-4 rounded-xl bg-gradient-to-br from-violet-100 to-emerald-50 p-5 sm:flex-row sm:items-center sm:justify-between dark:from-violet-950 dark:to-emerald-950">
        <div className="min-w-0 space-y-2">
          <p className="text-xs font-bold tracking-widest text-primary">PROMPT-DOCK</p>
          <p className="break-words text-xl font-bold">{skill.title}</p>
          <p className="text-sm">by @{skill.author.username} · {categoryName ?? `Category #${skill.category_id}`}</p>
          <p className="break-words text-sm text-muted-foreground">{skill.description}</p>
        </div>
        {qr ? <Image src={qr} alt={`QR code linking to ${skill.title}`} width={144} height={144} unoptimized className="size-36 self-center rounded bg-white p-2 sm:self-auto" /> : <p role="status" className="text-sm">Preparing QR code…</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={() => void copySkill()}><CopyIcon aria-hidden="true" /> Copy</Button>
        <Button type="button" variant="outline" onClick={() => void share()}><Share2Icon aria-hidden="true" /> Share</Button>
        <Button type="button" variant="outline" onClick={() => void copyLink()} disabled={!qr}><CopyIcon aria-hidden="true" /> Copy link</Button>
        <Button type="button" onClick={() => void downloadCard()} disabled={!qr}><DownloadIcon aria-hidden="true" /> Download card</Button>
      </div>
      <p role="status" aria-live="polite" className="text-sm text-muted-foreground">{message}</p>
    </section>
  )
}

function wrapText(context: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = []
  let line = ""
  for (const word of text.split(/\s+/)) {
    const candidate = line ? `${line} ${word}` : word
    if (line && context.measureText(candidate).width > maxWidth) {
      lines.push(line)
      line = word
    } else line = candidate
  }
  if (line) lines.push(line)
  return lines
}

function slug(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "skill"
}

// The plain skill link, without the page's ?from= back link
function shareUrl(id: number) {
  return `${window.location.origin}/skills/${id}`
}
