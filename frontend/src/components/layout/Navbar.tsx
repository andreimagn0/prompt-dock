"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useAuth } from "@/context/AuthContext"
import { Menu } from "lucide-react"
import { Button, buttonVariants } from "@/components/ui/button"
import { LogoutButton } from "@/components/layout/LogoutButton"
import { ThemeToggle } from "@/components/layout/ThemeToggle"
import { Logo } from "@/components/layout/Logo"
import { NotificationBell } from "@/components/notifications/NotificationBell"
import { UserAvatar } from "@/components/common/UserAvatar"
import { cn } from "@/lib/utils"
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"

type NavLinkProps = React.ComponentProps<typeof Link> & { href: string }

// Mirrors React Router's NavLink: marks the current route with aria-current.
function NavLink({ href, ...props }: NavLinkProps) {
  const pathname = usePathname()
  const isActive = href === "/" ? pathname === "/" : pathname.startsWith(href)

  return (
    <Link href={href} aria-current={isActive ? "page" : undefined} {...props} />
  )
}

// Ghost button that turns tinted when it's the current page.
const navLinkClass = cn(
  buttonVariants({ variant: "ghost" }),
  "aria-[current=page]:bg-secondary aria-[current=page]:text-secondary-foreground"
)

function NavLinks() {
  const { user } = useAuth()

  return (
    <>
      <NavLink href="/" className={navLinkClass}>
        Home
      </NavLink>

      <NavLink href="/discover" className={buttonVariants({ variant: "ghost" })}>
        Discover
      </NavLink>

      <NavLink href="/categories" className={navLinkClass}>
        Categories
      </NavLink>

      {user ? (
        <>
          <NavLink href="/skills/new" className={navLinkClass}>
            New skill
          </NavLink>

          <NavLink href="/workflows" className={navLinkClass}>
            Workflows
          </NavLink>

          <NotificationBell />

          <NavLink href="/profile" className={navLinkClass}>
            <UserAvatar user={user} className="size-6 border text-xs" />
            {user.username}
          </NavLink>

          <LogoutButton variant="outline">Logout</LogoutButton>
        </>
      ) : (
        <>
          <NavLink
            href="/login"
            className={buttonVariants({ variant: "outline" })}
          >
            Log in
          </NavLink>

          <NavLink href="/register" className={buttonVariants()}>
            Sign up
          </NavLink>
        </>
      )}
    </>
  )
}

export function Navbar() {
  return (
    <header className="border-b bg-background">
      <nav className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
        <Link
          href="/"
          className="flex items-center gap-2 font-heading text-xl font-semibold"
        >
          <Logo className="size-7" />
          Prompt-Dock
        </Link>

        <div className="flex items-center gap-1">
          <div className="hidden items-center gap-1 md:flex">
            <NavLinks />
          </div>

          <ThemeToggle />

          <Sheet>
            <SheetTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  className="md:hidden"
                  aria-label="Open menu"
                />
              }
            >
              <Menu />
            </SheetTrigger>

            <SheetContent className="flex flex-col gap-2 p-4">
              <SheetTitle>Menu</SheetTitle>
              <NavLinks />
            </SheetContent>
          </Sheet>
        </div>
      </nav>
    </header>
  )
}
