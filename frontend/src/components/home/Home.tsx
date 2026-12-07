"use client"

import { useAuth } from "@/context/AuthContext"
import { LoadingState } from "@/components/common/LoadingState"
import { PublicWelcome } from "./PublicWelcome"
import { WelcomeHub } from "./WelcomeHub"

// Logged-in users get their personal hub; everyone else gets the public
// welcome. Public discovery stays at /discover for both.
export function Home() {
  const { user, loading } = useAuth()

  if (loading) return <LoadingState />

  // key: a different account starts with fresh section state
  return user ? <WelcomeHub key={user.id} user={user} /> : <PublicWelcome />
}
