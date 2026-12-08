import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import QRCode from "qrcode"
import { toast } from "sonner"
import { SkillShareCard } from "@/components/skills/SkillShareCard"
import type { Skill } from "@/api/skills"

jest.mock("sonner", () => ({ toast: { success: jest.fn(), error: jest.fn() } }))
jest.mock("qrcode", () => ({ __esModule: true, default: { toDataURL: jest.fn() } }))

const skill: Skill = {
  id: 42, title: "Research assistant", description: "Summarizes sources", content: "Private prompt body",
  current_version: 2, parent_skill_id: null, user_id: 1, author: { id: 1, username: "alice" },
  category_id: 3, is_public: true, tags: [], average_rating: null, created_at: "2026-01-01", updated_at: "2026-01-01",
}

describe("SkillShareCard", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    jest.mocked(QRCode.toDataURL).mockResolvedValue("data:image/png;base64,qr-preview" as never)
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: jest.fn().mockResolvedValue(undefined) } })
  })

  it("shows public preview metadata and a QR code, and copies the stable page link", async () => {
    render(<SkillShareCard skill={skill} categoryName="Research" />)
    expect(await screen.findByRole("img", { name: "QR code linking to Research assistant" })).toBeTruthy()
    expect(screen.getByText("by @alice · Research")).toBeTruthy()
    expect(screen.getByRole("button", { name: "Share" })).toBeTruthy()
    expect(screen.getByRole("button", { name: "Download card" })).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Copy link" }))
    // the plain skill link, without the page's ?from= back link
    const link = `${window.location.origin}/skills/42`
    expect(QRCode.toDataURL).toHaveBeenCalledWith(link, expect.anything())
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(link)
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Link copied."))
  })

  it("copies the skill text from the card", async () => {
    render(<SkillShareCard skill={skill} categoryName="Research" />)
    fireEvent.click(screen.getByRole("button", { name: "Copy" }))
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith("Private prompt body")
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Skill copied"))
  })

  it("never creates or renders a QR code for a private skill", () => {
    render(<SkillShareCard skill={{ ...skill, is_public: false }} categoryName="Research" />)
    expect(screen.queryByRole("region", { name: "Share this skill" })).toBeNull()
    expect(QRCode.toDataURL).not.toHaveBeenCalled()
  })
})
