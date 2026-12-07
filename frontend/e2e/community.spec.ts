
import { test, expect } from "@playwright/test"
import { login } from "./helpers"

test("user can create, edit, and delete a comment", async ({ page }) => {
    const originalComment = `Test comment ${Date.now()}`
    const editedComment = `Edited comment ${Date.now()}`

    // Log in and open the seeded skill
    await login(page)
    await page.goto("/discover")

    await page.getByRole("link", { name: "Study plan generator" }).click()

    // Create a comment
    await page.getByLabel("Write a comment").fill(originalComment)
    await page.getByRole("button", { name: "Post comment" }).click()

    // Wait until the comment is posted and submission finishes
    await expect(
        page.getByText(originalComment, { exact: true })
    ).toBeVisible()

    await expect(page.getByLabel("Write a comment")).toBeEnabled()

    // Locate the buttons immediately after this comment's text
    const commentActions = page
        .getByText(originalComment, { exact: true })
        .locator("xpath=following-sibling::div[1]")

    // Edit the comment
    await commentActions.getByRole("button", {
        name: "Edit",
        exact: true,
    }).click()

    await page.getByLabel("Edit comment").fill(editedComment)
    await page.getByRole("button", { name: "Save", exact: true }).click()

    // Verify the edit
    await expect(
        page.getByText(editedComment, { exact: true })
    ).toBeVisible()

    await expect(
        page.getByText(originalComment, { exact: true })
    ).not.toBeVisible()

    // Locate the Delete button for the edited comment
    const editedActions = page
        .getByText(editedComment, { exact: true })
        .locator("xpath=following-sibling::div[1]")

    // Delete the comment
    page.once("dialog", (dialog) => dialog.accept())

    await editedActions.getByRole("button", {
        name: "Delete",
        exact: true,
    }).click()

    // Verify deletion
    await expect(
        page.getByText(editedComment, { exact: true })
    ).not.toBeVisible()
})
