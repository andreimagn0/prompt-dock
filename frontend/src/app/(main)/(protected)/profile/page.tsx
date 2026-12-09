"use client"

import { ArrowLeftIcon } from "lucide-react"

import { useEffect, useState, type SubmitEvent } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { useAuth } from "@/context/AuthContext"
import { getErrorMessage } from "@/api/api"
import type { User } from "@/api/auth"
import {
    deleteMe,
    getUserSkills,
    removeAvatar,
    updateMe,
    uploadAvatar,
    type UpdateUserData,
} from "@/api/users"
import { getSavedSkills, type SavedSkill } from "@/api/community"
import type { SkillList } from "@/api/skills"
import { getCategories, type Category } from "@/api/categories"
import {
    getEmailNotificationPreference,
    updateEmailNotificationPreference,
} from "@/lib/notifications"
import { cn } from "@/lib/utils"
import { buttonVariants } from "@/components/ui/button"
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, passwordError } from "@/lib/password"
import { Button } from "@/components/ui/button"
import { LogoutButton } from "@/components/layout/LogoutButton"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { SkillCard } from "@/components/skills/SkillCard"
import { CollectionsSection } from "@/components/collections/CollectionsSection"
import { LoadingState } from "@/components/common/LoadingState"
import { UserAvatar } from "@/components/common/UserAvatar"
import { ErrorState } from "@/components/common/ErrorState"
import { EmptyState } from "@/components/common/EmptyState"
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from "@/components/ui/alert-dialog"

type Tab = "profile" | "settings"

export default function ProfilePage() {
    const { user } = useAuth()
    const [tab, setTab] = useState<Tab>("profile")

    if (!user) return null

    const menuClass = (active: boolean) =>
        cn(
            "justify-start text-lg font-bold",
            active
                ? "bg-secondary text-secondary-foreground"
                : "text-muted-foreground"
        )

    return (
        <div className="flex flex-col gap-8">

            {/* Banner */}
            <section className="flex flex-col gap-6 rounded-[20px] bg-secondary p-6 md:px-10 md:py-8">
                <Link
                    href="/"
                    className={cn(
                        buttonVariants({ variant: "ghost" }),
                        "-ml-4 self-start"
                    )}
                >
                    <ArrowLeftIcon aria-hidden="true" />
                    Home
                </Link>

                <div className="flex flex-col items-center gap-4 md:flex-row">
                    <UserAvatar
                        user={user}
                        className="size-20 text-4xl"
                    />

                    <h1 className="text-4xl font-bold">
                        @{user.username}
                    </h1>
                </div>
            </section>

            <div className="flex flex-col gap-8 md:flex-row">

                {/* Menu */}
                <nav
                    className="flex justify-between md:w-44 md:flex-col md:justify-start"
                    aria-label="Profile"
                >
                    <Button
                        variant="ghost"
                        className={menuClass(tab === "profile")}
                        aria-current={tab === "profile"}
                        onClick={() => setTab("profile")}
                    >
                        Profile
                    </Button>

                    <Button
                        variant="ghost"
                        className={menuClass(tab === "settings")}
                        aria-current={tab === "settings"}
                        onClick={() => setTab("settings")}
                    >
                        Settings
                    </Button>

                    <LogoutButton
                        variant="ghost"
                        className={menuClass(false)}
                    >
                        Sign out
                    </LogoutButton>
                </nav>

                {/* Content */}
                <div className="flex-1">
                    {tab === "profile" ? (
                        <div className="flex flex-col gap-10">
                            <ProfileOverview userId={user.id} />
                            <CollectionsSection />
                        </div>
                    ) : (
                        <div className="flex max-w-md flex-col gap-8">
                            <ProfilePicture user={user} />
                            <EmailNotificationSettings />
                            <EditProfileForm user={user} />
                            <DeleteAccount />
                        </div>
                    )}
                </div>

            </div>
        </div>
    )
}

function ProfileOverview({ userId }: { userId: number }) {
    const [contributions, setContributions] =
        useState<SkillList | null>(null)
    const [saved, setSaved] = useState<SavedSkill[] | null>(null)
    const [categories, setCategories] = useState<Category[]>([])
    const [error, setError] = useState("")

    useEffect(() => {
        Promise.all([
            getUserSkills(userId, { limit: 4 }),
            getSavedSkills(),
            getCategories(),
        ])
            .then(([skills, savedSkills, allCategories]) => {
                setContributions(skills)
                setSaved(savedSkills)
                setCategories(allCategories)
            })
            .catch((err) => setError(getErrorMessage(err)))
    }, [userId])

    if (error) return <ErrorState message={error} />
    if (!contributions || !saved) return <LoadingState />

    const categoryName = (id: number) =>
        categories.find((c) => c.id === id)?.name

    return (
        <div className="grid items-start gap-8 md:grid-cols-2">

            <section className="flex flex-col gap-3">
                <h2 className="text-2xl font-semibold">
                    Contributions
                </h2>

                {contributions.data.length === 0 ? (
                    <EmptyState message="You haven't shared any skills yet." />
                ) : (
                    contributions.data.map((s) => (
                        <SkillCard
                            key={s.id}
                            skill={s}
                            categoryName={categoryName(s.category_id)}
                            from="/profile"
                        />
                    ))
                )}

                {contributions.total > contributions.data.length && (
                    <Link
                        href={`/users/${userId}`}
                        className="text-primary"
                    >
                        see all →
                    </Link>
                )}
            </section>

            <section className="flex flex-col gap-3">
                <h2 className="text-2xl font-semibold">
                    Saved
                </h2>

                {saved.length === 0 ? (
                    <EmptyState message="No saved skills yet." />
                ) : (
                    saved.slice(0, 4).map((s) => (
                        <SkillCard
                            key={s.id}
                            skill={s.skill}
                            categoryName={categoryName(
                                s.skill.category_id
                            )}
                            from="/profile"
                        />
                    ))
                )}
            </section>

        </div>
    )
}

const AVATAR_MAX_BYTES = 2 * 1024 * 1024

function ProfilePicture({ user }: { user: User }) {
    const { setUser } = useAuth()
    const [error, setError] = useState("")
    const [busy, setBusy] = useState(false)

    async function save(
        request: () => Promise<User>,
        done: string
    ) {
        setBusy(true)

        try {
            setUser(await request())
            toast.success(done)
        } catch (err) {
            setError(getErrorMessage(err))
        } finally {
            setBusy(false)
        }
    }

    function choose(file: File | undefined) {
        setError("")

        if (!file) return

        if (file.size > AVATAR_MAX_BYTES) {
            setError("Use an image under 2 MB.")
            return
        }

        void save(
            () => uploadAvatar(file),
            "Profile picture updated"
        )
    }

    return (
        <section
            className="flex flex-col gap-3"
            aria-labelledby="profile-picture-heading"
        >
            <h2
                id="profile-picture-heading"
                className="text-lg font-semibold"
            >
                Profile picture
            </h2>

            <div className="flex items-center gap-4">
                <UserAvatar
                    user={user}
                    className="size-16 text-2xl"
                />

                <div className="flex flex-col gap-2">
                    <Label htmlFor="profile-picture">
                        Upload a picture
                    </Label>

                    <Input
                        id="profile-picture"
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        disabled={busy}
                        onChange={(e) => {
                            choose(e.target.files?.[0])
                            e.target.value = ""
                        }}
                    />

                    <p className="text-sm text-muted-foreground">
                        PNG, JPEG or WebP, up to 2 MB.
                    </p>
                </div>
            </div>

            {user.avatar_updated_at && (
                <Button
                    type="button"
                    variant="outline"
                    className="self-start"
                    disabled={busy}
                    onClick={() =>
                        void save(
                            removeAvatar,
                            "Profile picture removed"
                        )
                    }
                >
                    Remove picture
                </Button>
            )}

            {error && (
                <p
                    role="alert"
                    className="text-sm text-destructive"
                >
                    {error}
                </p>
            )}
        </section>
    )
}

function EmailNotificationSettings() {
    const [enabled, setEnabled] = useState(true)
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState("")

    useEffect(() => {
        getEmailNotificationPreference()
            .then((value) => {
                setEnabled(value)
            })
            .catch((err) => {
                setError(getErrorMessage(err))
            })
            .finally(() => {
                setLoading(false)
            })
    }, [])

    async function handleChange(
        event: React.ChangeEvent<HTMLInputElement>
    ) {
        const nextValue = event.target.checked

        setEnabled(nextValue)
        setSaving(true)
        setError("")

        try {
            const savedValue =
                await updateEmailNotificationPreference(
                    nextValue
                )

            setEnabled(savedValue)

            toast.success(
                savedValue
                    ? "Email notifications enabled"
                    : "Email notifications disabled"
            )
        } catch (err) {
            setEnabled(!nextValue)
            setError(getErrorMessage(err))
        } finally {
            setSaving(false)
        }
    }

    return (
        <section className="flex flex-col gap-3">
            <h2 className="text-lg font-semibold">
                Email notifications
            </h2>

            <p className="text-sm text-muted-foreground">
                Receive emails when other users interact with your
                skills.
            </p>

            {loading ? (
                <p className="text-sm text-muted-foreground">
                    Loading preference...
                </p>
            ) : (
                <label className="flex cursor-pointer items-center gap-3">
                    <input
                        type="checkbox"
                        checked={enabled}
                        disabled={saving}
                        onChange={handleChange}
                        className="h-4 w-4"
                    />

                    <span className="text-sm font-medium">
                        Send me email notifications
                    </span>
                </label>
            )}

            {saving && (
                <p className="text-sm text-muted-foreground">
                    Saving...
                </p>
            )}

            {error && (
                <p
                    role="alert"
                    className="text-sm text-destructive"
                >
                    {error}
                </p>
            )}
        </section>
    )
}

function EditProfileForm({ user }: { user: User }) {
    const { setUser } = useAuth()

    const [username, setUsername] = useState(user.username)
    const [email, setEmail] = useState(user.email)
    const [currentPassword, setCurrentPassword] =
        useState("")
    const [newPassword, setNewPassword] = useState("")
    const [confirmNewPassword, setConfirmNewPassword] =
        useState("")
    const [error, setError] = useState("")
    const [submitting, setSubmitting] = useState(false)

    async function handleSubmit(e: SubmitEvent) {
        e.preventDefault()
        setError("")

        if (newPassword !== confirmNewPassword) {
            setError("New passwords do not match")
            return
        }

        if (newPassword && passwordError(newPassword)) {
            setError(passwordError(newPassword))
            return
        }

        setSubmitting(true)

        const data: UpdateUserData = {
            current_password: currentPassword,
            username,
            email,
        }

        if (newPassword) {
            data.new_password = newPassword
        }

        try {
            const updated = await updateMe(data)
            setUser(updated)
            setCurrentPassword("")
            setNewPassword("")
            setConfirmNewPassword("")
            toast.success("Profile updated")
        } catch (err) {
            setError(getErrorMessage(err))
        } finally {
            setSubmitting(false)
        }
    }

    return (
        <form
            onSubmit={handleSubmit}
            className="flex flex-col gap-4"
        >
            <h2 className="text-lg font-semibold">
                Edit profile
            </h2>

            <div className="flex flex-col gap-2">
                <Label htmlFor="username">
                    Username
                </Label>

                <Input
                    id="username"
                    required
                    minLength={3}
                    maxLength={30}
                    pattern="[A-Za-z0-9_]+"
                    title="Letters, numbers, and underscores only"
                    value={username}
                    onChange={(e) =>
                        setUsername(e.target.value)
                    }
                />
            </div>

            <div className="flex flex-col gap-2">
                <Label htmlFor="email">
                    Email
                </Label>

                <Input
                    id="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) =>
                        setEmail(e.target.value)
                    }
                />
            </div>

            <div className="flex flex-col gap-2">
                <Label htmlFor="newPassword">
                    New password
                </Label>

                <Input
                    id="newPassword"
                    type="password"
                    autoComplete="new-password"
                    minLength={PASSWORD_MIN_LENGTH}
                    maxLength={PASSWORD_MAX_LENGTH}
                    placeholder="Leave blank to keep your password"
                    value={newPassword}
                    onChange={(e) =>
                        setNewPassword(e.target.value)
                    }
                />
            </div>

            <div className="flex flex-col gap-2">
                <Label htmlFor="confirmNewPassword">
                    Confirm new password
                </Label>

                <Input
                    id="confirmNewPassword"
                    type="password"
                    autoComplete="new-password"
                    required={newPassword !== ""}
                    value={confirmNewPassword}
                    onChange={(e) =>
                        setConfirmNewPassword(
                            e.target.value
                        )
                    }
                />
            </div>

            <div className="flex flex-col gap-2">
                <Label htmlFor="currentPassword">
                    Current password
                </Label>

                <Input
                    id="currentPassword"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={currentPassword}
                    onChange={(e) =>
                        setCurrentPassword(
                            e.target.value
                        )
                    }
                />
            </div>

            {error && (
                <p
                    className="text-sm text-destructive"
                    role="alert"
                >
                    {error}
                </p>
            )}

            <Button
                type="submit"
                disabled={submitting}
            >
                {submitting
                    ? "Saving..."
                    : "Save changes"}
            </Button>
        </form>
    )
}

function DeleteAccount() {
    const { logout } = useAuth()
    const [deleting, setDeleting] = useState(false)

    async function handleDelete() {
        setDeleting(true)

        try {
            await deleteMe()
            logout()
            toast.success("Account deleted")
        } catch (err) {
            toast.error(getErrorMessage(err))
        } finally {
            setDeleting(false)
        }
    }

    return (
        <AlertDialog>
            <AlertDialogTrigger
                render={<Button variant="destructive" />}
            >
                Delete account
            </AlertDialogTrigger>

            <AlertDialogContent>

                <AlertDialogHeader>
                    <AlertDialogTitle>
                        Delete your account?
                    </AlertDialogTitle>

                    <AlertDialogDescription>
                        This action cannot be undone. This
                        will permanently delete your account
                        and remove all your data.
                    </AlertDialogDescription>
                </AlertDialogHeader>

                <AlertDialogFooter>
                    <AlertDialogCancel>
                        Cancel
                    </AlertDialogCancel>

                    <AlertDialogAction
                        variant="destructive"
                        onClick={handleDelete}
                        disabled={deleting}
                    >
                        {deleting
                            ? "Deleting..."
                            : "Delete"}
                    </AlertDialogAction>
                </AlertDialogFooter>

            </AlertDialogContent>
        </AlertDialog>
    )
}