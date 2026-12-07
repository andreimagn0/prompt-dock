"use client"

import { createContext, useContext, useState, useEffect, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { setSessionExpiredHandler } from '@/api/api'
import { currentLoginHref } from '@/lib/loginRedirect'
import { getMe, login as loginRequest, logout as logoutRequest, type User } from '@/api/auth'

type AuthContextType = {
    user: User | null
    loading: boolean
    loggedOut: boolean // the user chose to log out, so protected pages go home
    login: (identifier: string, password: string) => Promise<void>;
    logout: () => Promise<void>;
    setUser: (user: User | null) => void;
}

const AuthContext = createContext<AuthContextType | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<User | null>(null)
    const [loading, setLoading] = useState(true)
    const [loggedOut, setLoggedOut] = useState(false)
    const router = useRouter()

    // On page load, ask the backend who is logged in. 
    // The browser sends the cookie automatically.
    useEffect(() => {
        getMe()
            .then(setUser)
            .catch(() => setUser(null)) // no cookie, or it expired
            .finally(() => setLoading(false))
    }, [])

    // If the session runs out while logged in, log out and go to the login page
    useEffect(() => {
        if (!user) return
        setSessionExpiredHandler((duringSave) => {
            if (duringSave) {
                toast.error("Your session expired. Log in again in a new tab, then save.", {
                    id: "session-expired",
                    action: { label: "Log in", onClick: () => window.open("/login", "_blank") },
                })
                return
            }
            setSessionExpiredHandler(null) // only once, even if several requests fail
            setUser(null)
            toast.error("Your session expired. Please log in again.")
            router.replace(currentLoginHref())
        })
        return () => setSessionExpiredHandler(null)
    }, [user, router])

    async function login(identifier: string, password: string) {
        await loginRequest({ identifier, password }) // backend sets the cookie
        setUser(await getMe())
        setLoggedOut(false)
    }

    async function logout() {
        await logoutRequest().catch(() => {}) // backend deletes the cookie
        setLoggedOut(true)
        setUser(null)
        router.replace("/")
    }

    return (
        <AuthContext.Provider value={{ user, loading, loggedOut, login, logout, setUser }}>
            {children}
        </AuthContext.Provider>
    )
}

export function useAuth() {
    const context = useContext(AuthContext)
    if (!context) {
        throw new Error('useAuth must be used within an AuthProvider')
    }
    return context
}