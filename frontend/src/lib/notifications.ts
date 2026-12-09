import api from "@/api/api"

export type NotificationActor = {
  id: number
  username: string
}

export type Notification = {
  id: number
  event_type: string
  is_read: boolean
  created_at: string
  read_at: string | null
  actor: NotificationActor
  target_skill_id: number | null
}

export type EmailNotificationPreference = {
  email_enabled: boolean
}

export async function getNotifications(): Promise<Notification[]> {
  const response = await api.get<Notification[]>("/notifications")
  return response.data
}

export async function getUnreadNotificationCount(): Promise<number> {
  const response = await api.get<{ unread_count: number }>(
    "/notifications/unread-count"
  )

  return response.data.unread_count
}

export async function markNotificationRead(id: number): Promise<Notification> {
  const response = await api.put<Notification>(`/notifications/${id}/read`)
  return response.data
}

export async function markAllNotificationsRead(): Promise<void> {
  await api.put("/notifications/read-all")
}

export async function deleteNotification(id: number): Promise<void> {
  await api.delete(`/notifications/${id}`)
}

export async function clearNotifications(): Promise<void> {
  await api.delete("/notifications")
}

export async function getEmailNotificationPreference(): Promise<boolean> {
  const response = await api.get<EmailNotificationPreference>(
    "/notifications/email-preference"
  )

  return response.data.email_enabled
}

export async function updateEmailNotificationPreference(
  emailEnabled: boolean
): Promise<boolean> {
  const response = await api.put<EmailNotificationPreference>(
    "/notifications/email-preference",
    {
      email_enabled: emailEnabled,
    }
  )

  return response.data.email_enabled
}
