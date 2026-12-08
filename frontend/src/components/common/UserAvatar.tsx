import { cn } from "@/lib/utils"

type Props = {
  user: { id: number; username: string; avatar_updated_at?: string | null }
  className?: string
}

// The user's profile picture, or the first letter of their username without one.
// The picture's address includes when it changed, so a new one shows straight away.
export function UserAvatar({ user, className }: Props) {
  const frame = cn(
    "flex shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-foreground bg-card font-heading font-bold",
    className
  )

  if (!user.avatar_updated_at) {
    return (
      <div aria-hidden="true" className={frame}>
        {user.username[0].toUpperCase()}
      </div>
    )
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element -- served by our API, not a static asset
    <img
      src={`${process.env.NEXT_PUBLIC_API_URL}/users/${user.id}/avatar?v=${encodeURIComponent(user.avatar_updated_at)}`}
      alt=""
      className={cn(frame, "object-cover")}
    />
  )
}
