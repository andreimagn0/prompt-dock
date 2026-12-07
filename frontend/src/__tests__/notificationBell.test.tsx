import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { NotificationBell } from "@/components/notifications/NotificationBell"
import {
  clearNotifications,
  getNotifications,
  getUnreadNotificationCount,
  type Notification,
} from "@/lib/notifications"

jest.mock("@/lib/notifications", () => ({
  getNotifications: jest.fn(),
  getUnreadNotificationCount: jest.fn(),
  markNotificationRead: jest.fn(),
  markAllNotificationsRead: jest.fn(),
  clearNotifications: jest.fn(),
}))

const comment: Notification = {
  id: 1,
  event_type: "comment",
  is_read: false,
  created_at: "2026-12-01T00:00:00Z",
  read_at: null,
  actor: { id: 2, username: "bob" },
  target_skill_id: 5,
}

beforeEach(() => {
  jest.mocked(getNotifications).mockResolvedValue([comment])
  jest.mocked(getUnreadNotificationCount).mockResolvedValue(1)
  jest.mocked(clearNotifications).mockResolvedValue()
})

it("clears all notifications", async () => {
  render(<NotificationBell />)
  await screen.findByLabelText("1 unread notifications")

  fireEvent.click(screen.getByRole("button", { name: "Notifications" }))
  fireEvent.click(screen.getByRole("button", { name: "Clear all" }))

  await waitFor(() => expect(screen.getByText("No notifications yet.")).toBeTruthy())
  expect(clearNotifications).toHaveBeenCalledTimes(1)
  expect(screen.queryByLabelText("1 unread notifications")).toBeNull()
  expect(screen.queryByRole("button", { name: "Clear all" })).toBeNull()
})
