import axios from "axios"

const api = axios.create({ 
  baseURL: process.env.NEXT_PUBLIC_API_URL,
  withCredentials: true,
})

api.interceptors.request.use((config) => {
  // Without a base URL, relative paths like "/categories" hit the Next.js
  // server and come back as HTML pages instead of JSON. Fail the request so
  // pages show their error state rather than crashing on the wrong shape.
  if (!config.baseURL) {
    throw new Error(
      "NEXT_PUBLIC_API_URL is not set. Copy .env.example to .env.local and restart the dev server."
    )
  }
  return config
})

// AuthContext sets this while someone is logged in
export const SESSION_EXPIRED_DETAIL = "Invalid or expired token"

type SessionExpiredHandler = (duringSave: boolean) => void

let onSessionExpired: SessionExpiredHandler | null = null

export function setSessionExpiredHandler(handler: SessionExpiredHandler | null) {
  onSessionExpired = handler
}

// The backend sends this exact message when the login cookie is missing or
// expired. Other 401s, like a wrong password, must not log the user out.
api.interceptors.response.use(undefined, (error) => {
  if (axios.isAxiosError(error) && error.response?.data?.detail === SESSION_EXPIRED_DETAIL) {
    const method = error.config?.method?.toLowerCase() ?? "get"
    onSessionExpired?.(method !== "get")
  }
  return Promise.reject(error)
})

export function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    if (!error.response) return "Can't reach the server."
    const detail = error.response.data?.detail
    if (typeof detail === "string") return detail
    if (Array.isArray(detail)) return detail[0]?.msg ?? "Invalid input."
  }
  return "Something went wrong."

}

export function isNotFoundError(error: unknown): boolean {
  return axios.isAxiosError(error) && error.response?.status === 404
}

export default api