"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { useAuth } from "@/context/AuthContext"
import { LoadingState } from "@/components/common/LoadingState"
import { currentLoginHref } from "@/lib/loginRedirect"

export default function ProtectedLayout({ children }: { children: React.ReactNode }) {
    const { user, loading, loggedOut } = useAuth()
    const router = useRouter()

    useEffect(() => {
        // after choosing to log out, go home rather than to the login page
        if (!loading && !user) {
            router.replace(loggedOut ? "/" : currentLoginHref())
        }
    }, [loading, user, loggedOut, router])
    
    if (loading || !user) return <LoadingState />

    return children
}