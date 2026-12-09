"use client"

import { useEffect, useState, type SubmitEvent} from "react"
import Link from "next/link"
import { getErrorMessage } from "@/api/api"
import { useAuth } from "@/context/AuthContext"
import { useRouter } from "next/navigation"
import { register } from "@/api/auth"
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, passwordError } from "@/lib/password"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { AuthShowcase } from "@/components/auth/AuthShowcase"


export default function RegisterPage() {
    const { user, login } = useAuth()
    const router = useRouter()

    const [username, setUsername] = useState("")
    const [email, setEmail] = useState("")
    const [password, setPassword] = useState("")
    const [confirmPassword, setConfirmPassword] = useState("")
    const [error, setError] = useState("")
    const [submitting, setSubmitting] = useState(false)

    useEffect(() => {
        if (user) router.replace("/")
    }, [user, router])

    async function handleSubmit(e: SubmitEvent) {
        e.preventDefault()
        setError("")
        
        if (password !== confirmPassword) {
            setError("Passwords do not match")
            return
        }

        if (passwordError(password)) {
            setError(passwordError(password))
            return
        }

        setSubmitting(true)
        try {
            await register({ username, email, password })
            await login(email, password)
        } catch (err) {
            setError(getErrorMessage(err))
        } finally {
            setSubmitting(false)
        }
    }

    return (
        <div className="grid flex-1 md:grid-cols-2">
            <AuthShowcase className="order-last" />

            <form onSubmit={handleSubmit} className="mx-auto flex w-full max-w-md flex-col justify-center gap-4 p-6 md:p-10">
                <h1 className="text-4xl font-bold">Join the community</h1>

                    <Label htmlFor="username" className="-mb-2 text-sm font-semibold">Username</Label>
                    <Input
                        id="username"
                        placeholder="@username"
                        required minLength={3}
                        maxLength={30}
                        pattern="^[A-Za-z0-9_]+"
                        title="Letters, numbers, and underscores only"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                    />

                    <Label htmlFor="email" className="-mb-2 text-sm font-semibold">Email</Label>
                    <Input
                        id="email"
                        type="email"
                        placeholder="email"
                        required value={email}
                        onChange={(e) => setEmail(e.target.value)}
                    />

                    <Label htmlFor="password" className="-mb-2 text-sm font-semibold">Password</Label>
                    <Input
                        id="password"
                        type="password"
                        placeholder={`at least ${PASSWORD_MIN_LENGTH} characters, with a letter and a number`}
                        autoComplete="new-password"
                        required minLength={PASSWORD_MIN_LENGTH}
                        maxLength={PASSWORD_MAX_LENGTH}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                    />

                    <Label htmlFor="confirmPassword" className="-mb-2 text-sm font-semibold">Confirm Password</Label>
                    <Input
                        id="confirmPassword"
                        type="password"
                        placeholder="Confirm password"
                        required value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                    />

                {error && (
                    <p className="text-sm text-destructive" role="alert">{error}</p>
                )}

                <Button type="submit" disabled={submitting} className="h-12 text-lg">
                    {submitting ? "Creating account..." : "Create Account"}
                </Button>

                <p className="font-bold">
                    Already a member?{" "}
                    <Link href="/login" className="text-primary underline">Log in</Link>
                </p>
            </form>
        </div>
    )
}