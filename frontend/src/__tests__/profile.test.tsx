import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { toast } from "sonner"
import { AuthProvider } from "@/context/AuthContext"
import { getMe, logout, type User } from "@/api/auth"
import { updateMe, deleteMe, getUser, getUserSkills, uploadAvatar, removeAvatar } from "@/api/users"
import { getSavedSkills } from "@/api/community"
import { getCategories } from "@/api/categories"
import { getCollections } from "@/api/collections"
import { getEmailNotificationPreference } from "@/lib/notifications"
import type { Skill } from "@/api/skills"
import ProfilePage from "@/app/(main)/(protected)/profile/page"
import PublicProfilePage from "@/app/(main)/users/[userId]/page"
import { apiError, deferred } from "./helpers"

jest.mock("next/navigation", () => ({
    useRouter: () => ({ replace: jest.fn() }),
    useParams: () => ({ userId: "1" }),
}))

jest.mock("sonner", () => ({
    toast: { success: jest.fn(), error: jest.fn() },
}))

jest.mock("@/api/auth", () => ({
    login: jest.fn(),
    logout: jest.fn(),
    getMe: jest.fn(),
}))

jest.mock("@/api/users", () => ({
    updateMe: jest.fn(),
    deleteMe: jest.fn(),
    getUser: jest.fn(),
    getUserSkills: jest.fn(),
    uploadAvatar: jest.fn(),
    removeAvatar: jest.fn(),
}))

jest.mock("@/api/community", () => ({ getSavedSkills: jest.fn() }))
jest.mock("@/api/categories", () => ({ getCategories: jest.fn() }))
jest.mock("@/api/collections", () => ({ getCollections: jest.fn() }))
jest.mock("@/lib/notifications", () => ({ getEmailNotificationPreference: jest.fn(), updateEmailNotificationPreference: jest.fn() }))

const alice = { id: 1, username: "alice", email: "alice@example.com", created_at: "2026-01-01" }

const budgetSkill: Skill = {
    id: 1, title: "Budget my month", description: "Builds a budget", content: "...",
    current_version: 1, parent_skill_id: null, user_id: 1, author: { id: 1, username: "alice" }, category_id: 3,
    is_public: true, tags: [], average_rating: null, created_at: "2026-01-01", updated_at: "2026-01-01",
}

// Log in as alice and open the profile page
async function openProfile() {
    jest.mocked(getMe).mockResolvedValue(alice)
    render(<AuthProvider><ProfilePage /></AuthProvider>)
    await screen.findByRole("heading", { name: "@alice" })
}

async function openSettings() {
    await openProfile()
    fireEvent.click(screen.getByRole("button", { name: "Settings" }))
}

beforeEach(() => {
    jest.resetAllMocks()
    jest.mocked(logout).mockResolvedValue({} as never)
    jest.mocked(getUserSkills).mockResolvedValue({ data: [], page: 1, limit: 4, total: 0 })
    jest.mocked(getSavedSkills).mockResolvedValue([])
    jest.mocked(getCategories).mockResolvedValue([])
    jest.mocked(getCollections).mockResolvedValue([])
    jest.mocked(getEmailNotificationPreference).mockResolvedValue(true)
})

describe("ProfilePage settings", () => {
    it("sends the edited fields and current password", async () => {
        jest.mocked(updateMe).mockResolvedValue({ ...alice, username: "alice2", email: "alice2@example.com" })
        await openSettings()

        fireEvent.change(screen.getByLabelText("Username"), { target: { value: "alice2" } })
        fireEvent.change(screen.getByLabelText("Email"), { target: { value: "alice2@example.com" } })
        fireEvent.change(screen.getByLabelText("Current password"), { target: { value: "password123" } })
        fireEvent.click(screen.getByRole("button", { name: "Save changes" }))

        await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Profile updated"))
        expect(updateMe).toHaveBeenCalledTimes(1)
        expect(updateMe).toHaveBeenCalledWith({
            current_password: "password123",
            username: "alice2",
            email: "alice2@example.com",
        })
        expect(screen.getByRole("heading", { name: "@alice2" })).toBeTruthy()
        expect(screen.getByLabelText<HTMLInputElement>("Current password").value).toBe("")
    })

    it("sends a new password when one is entered and clears the password fields", async () => {
        jest.mocked(updateMe).mockResolvedValue(alice)
        await openSettings()

        fireEvent.change(screen.getByLabelText("New password"), { target: { value: "brand-new-pass1" } })
        fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: "brand-new-pass1" } })
        fireEvent.change(screen.getByLabelText("Current password"), { target: { value: "password123" } })
        fireEvent.click(screen.getByRole("button", { name: "Save changes" }))

        await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Profile updated"))
        expect(updateMe).toHaveBeenCalledWith({
            current_password: "password123",
            username: "alice",
            email: "alice@example.com",
            new_password: "brand-new-pass1",
        })
        for (const label of ["New password", "Confirm new password", "Current password"]) {
            expect(screen.getByLabelText<HTMLInputElement>(label).value).toBe("")
        }
    })

    it("stops when the new passwords do not match", async () => {
        await openSettings()

        fireEvent.change(screen.getByLabelText("New password"), { target: { value: "brand-new-pass1" } })
        fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: "different-pass" } })
        fireEvent.change(screen.getByLabelText("Current password"), { target: { value: "password123" } })
        fireEvent.click(screen.getByRole("button", { name: "Save changes" }))

        expect((await screen.findByRole("alert")).textContent).toBe("New passwords do not match")
        expect(updateMe).not.toHaveBeenCalled()
    })

    it("stops when the new password has no number", async () => {
        await openSettings()

        fireEvent.change(screen.getByLabelText("New password"), { target: { value: "onlyletters" } })
        fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: "onlyletters" } })
        fireEvent.change(screen.getByLabelText("Current password"), { target: { value: "password123" } })
        fireEvent.click(screen.getByRole("button", { name: "Save changes" }))

        expect((await screen.findByRole("alert")).textContent).toBe("Password must contain at least one letter and one number")
        expect(updateMe).not.toHaveBeenCalled()
    })

    it("limits the new password to 8 to 128 characters, like the backend", async () => {
        await openSettings()

        const newPassword = screen.getByLabelText<HTMLInputElement>("New password")
        expect(newPassword.minLength).toBe(8)
        expect(newPassword.maxLength).toBe(128)
        expect(newPassword.required).toBe(false)
        expect(screen.getByLabelText<HTMLInputElement>("Confirm new password").required).toBe(false)

        fireEvent.change(newPassword, { target: { value: "brand-new-pass1" } })
        expect(screen.getByLabelText<HTMLInputElement>("Confirm new password").required).toBe(true)
    })

    it("shows the backend error when the update fails", async () => {
        jest.mocked(updateMe).mockRejectedValue(apiError("Incorrect password", 401))
        await openSettings()

        fireEvent.change(screen.getByLabelText("Current password"), { target: { value: "wrong" } })
        fireEvent.click(screen.getByRole("button", { name: "Save changes" }))

        expect((await screen.findByRole("alert")).textContent).toBe("Incorrect password")
        expect(toast.success).not.toHaveBeenCalled()
        expect(screen.getByRole("heading", { name: "@alice" })).toBeTruthy()
    })
})

describe("ProfilePage account deletion", () => {
    it("does nothing until the deletion is confirmed", async () => {
        await openSettings()

        fireEvent.click(screen.getByRole("button", { name: "Delete account" }))
        expect(await screen.findByRole("alertdialog")).toBeTruthy()
        expect(deleteMe).not.toHaveBeenCalled()

        fireEvent.click(screen.getByRole("button", { name: "Cancel" }))

        await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull())
        expect(deleteMe).not.toHaveBeenCalled()
        expect(logout).not.toHaveBeenCalled()
    })

    it("deletes the account and logs out after confirming", async () => {
        jest.mocked(deleteMe).mockResolvedValue({} as never)
        await openSettings()

        fireEvent.click(screen.getByRole("button", { name: "Delete account" }))
        fireEvent.click(await screen.findByRole("button", { name: "Delete" }))

        await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Account deleted"))
        expect(deleteMe).toHaveBeenCalledTimes(1)
        expect(logout).toHaveBeenCalledTimes(1)
        // The page renders nothing once the user is cleared from auth state
        expect(screen.queryByRole("heading", { name: "@alice" })).toBeNull()
    })

    it("keeps the user logged in when deletion fails", async () => {
        jest.mocked(deleteMe).mockRejectedValue(apiError("Server error", 500))
        await openSettings()

        fireEvent.click(screen.getByRole("button", { name: "Delete account" }))
        fireEvent.click(await screen.findByRole("button", { name: "Delete" }))

        await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Server error"))
        expect(toast.success).not.toHaveBeenCalled()
        expect(logout).not.toHaveBeenCalled()
        // The dialog stays open so the user can retry or cancel
        expect(screen.getByRole("alertdialog")).toBeTruthy()
        await waitFor(() =>
            expect(screen.getByRole<HTMLButtonElement>("button", { name: "Delete" }).disabled).toBe(false)
        )
    })
})

describe("ProfilePage sign out", () => {
    it("logs out and clears the user", async () => {
        await openProfile()

        fireEvent.click(screen.getByRole("button", { name: "Sign out" }))
        fireEvent.click(await screen.findByRole("button", { name: "Log out" }))

        await waitFor(() => expect(screen.queryByRole("heading", { name: "@alice" })).toBeNull())
        expect(logout).toHaveBeenCalledTimes(1)
    })
})

describe("ProfilePage pending states", () => {
    it("disables Save changes while the update is in flight", async () => {
        const request = deferred<User>()
        jest.mocked(updateMe).mockReturnValue(request.promise)
        await openSettings()

        fireEvent.change(screen.getByLabelText("Current password"), { target: { value: "password123" } })
        fireEvent.click(screen.getByRole("button", { name: "Save changes" }))

        const button = await screen.findByRole<HTMLButtonElement>("button", { name: "Saving..." })
        expect(button.disabled).toBe(true)

        await act(async () => request.resolve(alice))

        expect(screen.getByRole<HTMLButtonElement>("button", { name: "Save changes" }).disabled).toBe(false)
    })

    it("disables Delete while the deletion is in flight", async () => {
        const request = deferred<never>()
        jest.mocked(deleteMe).mockReturnValue(request.promise)
        await openSettings()

        fireEvent.click(screen.getByRole("button", { name: "Delete account" }))
        fireEvent.click(await screen.findByRole("button", { name: "Delete" }))

        const button = await screen.findByRole<HTMLButtonElement>("button", { name: "Deleting..." })
        expect(button.disabled).toBe(true)

        await act(async () => request.reject(apiError("Server error", 500)))

        expect(screen.getByRole<HTMLButtonElement>("button", { name: "Delete" }).disabled).toBe(false)
    })
})

describe("ProfilePage tabs", () => {
    it("switches between the overview and settings", async () => {
        await openSettings()
        expect(screen.getByRole("button", { name: "Settings" }).getAttribute("aria-current")).toBe("true")
        expect(screen.queryByRole("heading", { name: "Contributions" })).toBeNull()

        fireEvent.click(screen.getByRole("button", { name: "Profile" }))

        expect(await screen.findByRole("heading", { name: "Contributions" })).toBeTruthy()
        expect(screen.getByRole("button", { name: "Profile" }).getAttribute("aria-current")).toBe("true")
        expect(screen.queryByRole("heading", { name: "Edit profile" })).toBeNull()
    })
})

describe("ProfilePage overview", () => {
    it("shows empty states when there are no contributions or saved skills", async () => {
        await openProfile()

        expect(await screen.findByText("You haven't shared any skills yet.")).toBeTruthy()
        expect(screen.getByText("No saved skills yet.")).toBeTruthy()
        expect(screen.queryByRole("link", { name: "see all →" })).toBeNull()
    })

    it("lists contributions and saved skills with their categories", async () => {
        jest.mocked(getUserSkills).mockResolvedValue({ data: [budgetSkill], page: 1, limit: 4, total: 1 })
        jest.mocked(getSavedSkills).mockResolvedValue([
            { id: 9, user_id: 1, skill_id: 2, created_at: "2026-01-01", skill: { ...budgetSkill, id: 2, title: "Plan a trip", category_id: 4 } },
        ])
        jest.mocked(getCategories).mockResolvedValue([
            { id: 3, name: "Finance", description: null },
            { id: 4, name: "Travel", description: null },
        ])

        await openProfile()

        expect(await screen.findByRole("heading", { name: "Budget my month" })).toBeTruthy()
        expect(screen.getByRole("heading", { name: "Plan a trip" })).toBeTruthy()
        expect(screen.getByText("Finance")).toBeTruthy()
        expect(screen.getByText("Travel")).toBeTruthy()
        expect(getUserSkills).toHaveBeenCalledWith(1, { limit: 4 })
    })

    it("only shows the first four saved skills", async () => {
        jest.mocked(getSavedSkills).mockResolvedValue(
            [1, 2, 3, 4, 5].map((n) => ({
                id: n, user_id: 1, skill_id: n, created_at: "2026-01-01",
                skill: { ...budgetSkill, id: n, title: `Saved skill ${n}` },
            }))
        )

        await openProfile()

        expect(await screen.findByRole("heading", { name: "Saved skill 4" })).toBeTruthy()
        expect(screen.queryByRole("heading", { name: "Saved skill 5" })).toBeNull()
    })

    it("links to the full public profile when there are more contributions", async () => {
        jest.mocked(getUserSkills).mockResolvedValue({ data: [budgetSkill], page: 1, limit: 4, total: 7 })

        await openProfile()

        const link = await screen.findByRole("link", { name: "see all →" })
        expect(link.getAttribute("href")).toBe("/users/1")
    })

    it("opens skills with a way back to the profile", async () => {
        jest.mocked(getUserSkills).mockResolvedValue({ data: [budgetSkill], page: 1, limit: 4, total: 1 })

        await openProfile()

        const link = await screen.findByRole("link", { name: "Budget my month" })
        expect(link.getAttribute("href")).toBe("/skills/1?from=%2Fprofile")
    })

    it("shows the user's collections", async () => {
        jest.mocked(getCollections).mockResolvedValue([{ id: 4, name: "School", created_at: "2026-12-01", skill_ids: [1] }])

        await openProfile()

        expect(await screen.findByRole("heading", { level: 2, name: "Collections" })).toBeTruthy()
        expect((await screen.findByRole("link", { name: /School/ })).textContent).toContain("1 skill")
    })

    it("shows an error when the profile sections fail to load", async () => {
        jest.mocked(getUserSkills).mockRejectedValue(apiError("Server down", 500))

        await openProfile()

        expect((await screen.findByRole("alert")).textContent).toContain("Server down")
    })
})

describe("PublicProfilePage", () => {
    it("shows the user and their skills", async () => {
        jest.mocked(getUser).mockResolvedValue({ id: 1, username: "alice", created_at: "2026-01-01" })
        jest.mocked(getUserSkills).mockResolvedValue({ data: [budgetSkill], page: 1, limit: 100, total: 1 })
        jest.mocked(getCategories).mockResolvedValue([{ id: 3, name: "Finance", description: null }])

        render(<PublicProfilePage />)

        expect(await screen.findByRole("heading", { name: "@alice" })).toBeTruthy()
        expect(getUser).toHaveBeenCalledWith("1")
        expect(screen.getByRole("heading", { name: "Contributions (1)" })).toBeTruthy()
        expect(screen.getByRole("heading", { name: "Budget my month" })).toBeTruthy()
        expect(screen.getByText("Builds a budget")).toBeTruthy()
        expect(screen.getByText("Finance")).toBeTruthy()
    })

    it("shows an empty state for a user with no public skills", async () => {
        jest.mocked(getUser).mockResolvedValue({ id: 1, username: "alice", created_at: "2026-01-01" })

        render(<PublicProfilePage />)

        expect(await screen.findByText("No public skills yet.")).toBeTruthy()
    })

    it("shows an error for a user that does not exist", async () => {
        jest.mocked(getUser).mockRejectedValue(apiError("User not found", 404))

        render(<PublicProfilePage />)

        expect((await screen.findByRole("alert")).textContent).toContain("User not found")
        expect(screen.queryByRole("heading", { name: "@alice" })).toBeNull()
    })
})

describe("profile picture", () => {
    const withPicture = { ...alice, avatar_updated_at: "2026-12-07T10:00:00Z" }
    const bannerPicture = () => document.querySelector<HTMLImageElement>("main img, section img")
    const pictureFile = (bytes: number, type = "image/png") =>
        new File([new Uint8Array(bytes)], "me.png", { type })

    it("shows the initial until a picture is added", async () => {
        await openProfile()

        expect(bannerPicture()).toBeNull()
        expect(screen.getByText("A")).toBeTruthy()
    })

    it("uploads a picture from settings and shows it", async () => {
        jest.mocked(uploadAvatar).mockResolvedValue(withPicture)
        await openSettings()
        const file = pictureFile(1000)

        fireEvent.change(screen.getByLabelText("Upload a picture"), { target: { files: [file] } })

        await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Profile picture updated"))
        expect(uploadAvatar).toHaveBeenCalledWith(file)
        expect(bannerPicture()?.getAttribute("src")).toContain("/users/1/avatar?v=2026-12-07T10%3A00%3A00Z")
    })

    it("refuses a picture over 2 MB without uploading it", async () => {
        await openSettings()

        fireEvent.change(screen.getByLabelText("Upload a picture"), {
            target: { files: [pictureFile(2 * 1024 * 1024 + 1)] },
        })

        expect(await screen.findByText("Use an image under 2 MB.")).toBeTruthy()
        expect(uploadAvatar).not.toHaveBeenCalled()
    })

    it("removes the picture", async () => {
        jest.mocked(getMe).mockResolvedValue(withPicture)
        jest.mocked(removeAvatar).mockResolvedValue({ ...alice, avatar_updated_at: null })
        render(<AuthProvider><ProfilePage /></AuthProvider>)
        await screen.findByRole("heading", { name: "@alice" })
        expect(bannerPicture()).not.toBeNull()
        fireEvent.click(screen.getByRole("button", { name: "Settings" }))

        fireEvent.click(screen.getByRole("button", { name: "Remove picture" }))

        await waitFor(() => expect(removeAvatar).toHaveBeenCalledTimes(1))
        await waitFor(() => expect(bannerPicture()).toBeNull())
    })

    it("shows another user's picture on their public profile", async () => {
        jest.mocked(getUser).mockResolvedValue({ id: 1, username: "alice", created_at: "2026-01-01", avatar_updated_at: "2026-12-07T10:00:00Z" })
        jest.mocked(getUserSkills).mockResolvedValue({ data: [], page: 1, limit: 100, total: 0 })

        render(<PublicProfilePage />)
        await screen.findByRole("heading", { name: "@alice" })

        expect(bannerPicture()?.getAttribute("src")).toContain("/users/1/avatar?v=")
    })
})
