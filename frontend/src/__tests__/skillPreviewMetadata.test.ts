import { getSkillPreviewMetadata, privateSkillMetadata } from "@/lib/skillPreviewMetadata"

describe("skill preview metadata", () => {
  it("builds social metadata from public skill fields without including content", async () => {
    const fetcher = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => fetcher.mock.calls.length === 1
        ? ({ title: "Research assistant", description: "Summarizes sources", content: "PRIVATE PROMPT BODY", category_id: 3, is_public: true, author: { username: "alice" } })
        : ({ name: "Research" }),
    })

    const metadata = await getSkillPreviewMetadata(42, "https://api.example/api/v1/", fetcher as unknown as typeof fetch)

    expect(metadata.title).toBe("Research assistant | Prompt-Dock")
    expect(metadata.description).toContain("Research")
    expect(metadata.description).toContain("@alice")
    expect(JSON.stringify(metadata)).not.toContain("PRIVATE PROMPT BODY")
    expect(fetcher).toHaveBeenNthCalledWith(1, "https://api.example/api/v1/skills/42", { next: { revalidate: 60 } })
  })

  it("returns non-indexable fallback metadata for private or unavailable skills", async () => {
    const fetcher = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ is_public: false, content: "secret" }) })
    await expect(getSkillPreviewMetadata(5, "https://api.example", fetcher as unknown as typeof fetch)).resolves.toEqual(privateSkillMetadata)
    await expect(getSkillPreviewMetadata(5, "")).resolves.toEqual(privateSkillMetadata)
  })
})
