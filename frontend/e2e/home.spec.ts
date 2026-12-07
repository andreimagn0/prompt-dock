import { test, expect } from "@playwright/test"
import { login } from "./helpers"

test("logged in home shows the welcome hub", async ({ page }) => {
    await login(page)

    await expect(page.getByRole("heading", { name: "Welcome, alice" })).toBeVisible()
    for (const section of ["Recently viewed", "Your recent skills", "Saved skills", "Recommended for you"]) {
        await expect(page.getByRole("heading", { name: section, exact: true })).toBeVisible()
    }
})

test("opening a skill adds it to recently viewed", async ({ page }) => {
    await login(page)
    // bob's skill, which alice hasn't saved: her own and saved skills have
    // their own sections, so recently viewed leaves them out

    await page.goto("/discover")
    await page.getByRole("link", { name: "Board game night picker" }).click()
    // level 1: the cards on /discover also have this title as a heading
    await expect(page).toHaveURL(/\/skills\/\d+$/)
    await expect(page.getByRole("heading", { level: 1, name: "Board game night picker" })).toBeVisible()

    await page.getByRole("link", { name: "Home" }).first().click()

    const recent = page.getByRole("region", { name: "Recently viewed" })
    await expect(recent.getByRole("link", { name: "Board game night picker" })).toBeVisible()
})

test("discovery stays one click away from the hub", async ({ page }) => {
    await login(page)

    await page.getByRole("navigation", { name: "Quick actions" }).getByRole("link", { name: "Discover skills" }).click()

    await expect(page).toHaveURL("/discover")
    await expect(page.getByRole("heading", { name: "Discover Skills" })).toBeVisible()
})
