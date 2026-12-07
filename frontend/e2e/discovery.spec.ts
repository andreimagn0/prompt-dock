import { test, expect } from "@playwright/test"
import { login } from "./helpers"

test("tag filters and sort stay in the URL through reload and Back", async ({ page }) => {
    await page.goto("/discover")

    await page.getByRole("button", { name: /^beginner/ }).click()
    await expect(page).toHaveURL("/discover?tag=beginner")
    await page.getByRole("button", { name: /^planning/ }).click()
    await expect(page).toHaveURL("/discover?tag=beginner&tag=planning")

    await page.getByLabel("Sort by").click()
    await page.getByRole("option", { name: "Highest rated" }).click()
    await expect(page).toHaveURL("/discover?tag=beginner&tag=planning&sort=rating")

    // only skills with both tags
    await expect(page.getByRole("link", { name: "Budget my month", exact: true })).toBeVisible()
    await expect(page.getByRole("link", { name: "Study plan generator", exact: true })).toBeVisible()
    await expect(page.getByRole("link", { name: "Code review checklist", exact: true })).not.toBeVisible()

    await page.reload()
    await expect(page.getByRole("button", { name: /^planning/ })).toHaveAttribute("aria-pressed", "true")
    await expect(page.getByLabel("Sort by")).toContainText("Highest rated")
    await expect(page.getByRole("link", { name: "Budget my month", exact: true })).toBeVisible()

    await page.goBack()
    await expect(page).toHaveURL("/discover?tag=beginner&tag=planning")
    await expect(page.getByLabel("Sort by")).toContainText("Newest")

    await page.getByRole("button", { name: "Clear all filters" }).click()
    await expect(page).toHaveURL("/discover")
})

test("search matches a category name", async ({ page }) => {
    await page.goto("/discover?search=coding")

    await expect(page.getByLabel("Search skills")).toHaveValue("coding")
    await expect(page.getByRole("link", { name: "Explain this error like I'm new" })).toBeVisible()
    await expect(page.getByRole("link", { name: "Budget my month", exact: true })).not.toBeVisible()
})

test("user can tag a skill and find it by its tag", async ({ page }) => {
    const title = `Tagged skill ${Date.now()}`
    const tag = `e2e-${Date.now()}`

    await login(page)
    await page.goto("/skills/new")

    await page.getByLabel("Title").fill(title)
    await page.getByLabel("Description").fill("Made by a UI test")
    await page.getByLabel("Content").fill("Prompt text")
    await page.getByLabel("Category").click()
    await page.getByRole("option", { name: "Writing & Communication" }).click()
    await page.getByLabel("Tags (optional)").fill(`${tag}, Email`)
    await page.getByLabel("Tags (optional)").press("Enter")
    await expect(page.getByRole("button", { name: "Remove tag email" })).toBeVisible()
    // the short test skill doesn't meet the quality recommendations
    await page.getByLabel("Publish without the open recommendations").check()
    await page.getByRole("button", { name: "Create skill" }).click()

    await expect(page.getByRole("heading", { name: title })).toBeVisible()
    await page.getByRole("link", { name: `Skills tagged ${tag}` }).click()

    await expect(page).toHaveURL(`/discover?tag=${tag}`)
    await expect(page.getByText("1 skill found")).toBeVisible()
    await page.getByRole("link", { name: title }).click()

    await page.getByRole("button", { name: "Delete skill" }).click()
    await page.getByRole("button", { name: "Delete", exact: true }).click()
    await expect(page).toHaveURL("/profile")
})
