"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { BellIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  clearNotifications,
  getNotifications,
  getUnreadNotificationCount,
  markAllNotificationsRead,
  markNotificationRead,
  type Notification,
} from "@/lib/notifications"

function notificationMessage(notification: Notification) {
  switch (notification.event_type) {
    case "comment":
      return `@${notification.actor.username} commented on your skill`
    case "rating":
      return `@${notification.actor.username} rated your skill`
    case "fork":
      return `@${notification.actor.username} forked your skill`
    case "like":
      return `@${notification.actor.username} liked your skill`
    default:
      return `@${notification.actor.username} interacted with your skill`
  }
}

export function NotificationBell() {
  const [open, setOpen] = useState(false)
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)

  useEffect(() => {
    let cancelled = false

    async function refreshNotifications() {
      try {
        const [items, count] = await Promise.all([
          getNotifications(),
          getUnreadNotificationCount(),
        ])

        if (cancelled) return

        setNotifications(items)
        setUnreadCount(count)
      } catch {
        // Notification failures should not break the navbar.
      }
    }

    void refreshNotifications()

    const intervalId = window.setInterval(() => {
      void refreshNotifications()
    }, 30_000)

    return () => {
      cancelled = true
      window.clearInterval(intervalId)
    }
  }, [])

  async function handleRead(notification: Notification) {
    if (!notification.is_read) {
      await markNotificationRead(notification.id)

      setNotifications((current) =>
        current.map((item) =>
          item.id === notification.id
            ? { ...item, is_read: true }
            : item
        )
      )

      setUnreadCount((count) => Math.max(0, count - 1))
    }

    setOpen(false)
  }

  async function handleMarkAllRead() {
    await markAllNotificationsRead()

    setNotifications((current) =>
      current.map((item) => ({
        ...item,
        is_read: true,
      }))
    )

    setUnreadCount(0)
  }

  async function handleClearAll() {
    await clearNotifications()
    setNotifications([])
    setUnreadCount(0)
  }

  return (
    <div className="relative">
      <Button
        variant="ghost"
        size="icon"
        aria-label="Notifications"
        onClick={() => setOpen((current) => !current)}
        className="relative"
      >
        <BellIcon />

        {unreadCount > 0 && (
          <span
            className="absolute -right-1 -top-1 flex min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-destructive-foreground"
            aria-label={`${unreadCount} unread notifications`}
          >
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </Button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 rounded-md border bg-popover p-3 shadow-md">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="font-semibold">Notifications</h2>

            <div className="flex gap-1">
              {unreadCount > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleMarkAllRead}
                >
                  Mark all read
                </Button>
              )}
              {notifications.length > 0 && (
                <Button variant="ghost" size="sm" onClick={handleClearAll}>
                  Clear all
                </Button>
              )}
            </div>
          </div>

          {notifications.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No notifications yet.
            </p>
          ) : (
            <div className="flex max-h-80 flex-col overflow-y-auto">
              {notifications.map((notification) => {
                const content = (
                  <div
                    className={`rounded-md p-2 text-sm hover:bg-muted ${
                      notification.is_read ? "" : "font-semibold"
                    }`}
                  >
                    {notificationMessage(notification)}
                  </div>
                )

                if (notification.target_skill_id === null) {
                  return (
                    <div key={notification.id}>
                      {content}
                    </div>
                  )
                }

                return (
                  <Link
                    key={notification.id}
                    href={`/skills/${notification.target_skill_id}`}
                    onClick={() => void handleRead(notification)}
                  >
                    {content}
                  </Link>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}