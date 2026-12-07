import { AxiosError, type AxiosAdapter, type AxiosResponse } from "axios"
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { AuthProvider } from "@/context/AuthContext"
import api from "@/api/api"
import { getMe, login, logout, register, type Token, type User } from "@/api/auth"
import { getCategories } from "@/api/categories"
import { getSkills } from "@/api/skills"
import { Navbar } from "@/components/layout/Navbar"
import ProtectedLayout from "@/app/(main)/(protected)/layout"
import LoginPage from "@/app/(auth)/login/page"
import RegisterPage from "@/app/(auth)/register/page"
import { apiError, deferred } from "./helpers"

const mockReplace = jest.fn()

jest.mock("next/navigation", () => ({
    useRouter: () => ({ replace: mockReplace }),
    usePathname: () => "/",
}))

jest.mock("@/api/auth", () => ({
    login: jest.fn(),
    logout: jest.fn(),
    register: jest.fn(),
    getMe: jest.fn(),
}))

// The showcase panel on the login and sign up pages loads these
jest.mock("@/api/categories", () => ({ getCategories: jest.fn() }))
jest.mock("@/api/skills", () => ({ getSkills: jest.fn() }))

const alice = { id: 1, username: "alice", email: "alice@example.com", created_at: "2026-01-01" }
const token = { message: "Logged in" }

// The page loads logged out (no cookie yet), then the login sets the cookie
function loggedOutUntilLogin() {
    jest.mocked(getMe)
        .mockRejectedValueOnce(apiError("Invalid or expired token", 401))
        .mockResolvedValue(alice)
}

function renderWithAuth(page: React.ReactNode) {
    render(<AuthProvider>{page}</AuthProvider>)
}

function fillLogin(identifier: string, password: string) {
    fireEvent.change(screen.getByLabelText("Username or email"), { target: { value: identifier } })
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: password } })
    fireEvent.click(screen.getByRole("button", { name: "Log in" }))
}

function fillRegister(fields: { username: string; email: string; password: string; confirm: string }) {
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: fields.username } })
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: fields.email } })
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: fields.password } })
    fireEvent.change(screen.getByLabelText("Confirm Password"), { target: { value: fields.confirm } })
    fireEvent.click(screen.getByRole("button", { name: "Create Account" }))
}

const expiredSession: AxiosAdapter = async (config) => {
    const response = { status: 401, statusText: "", data: { detail: "Invalid or expired token" }, headers: {}, config } as AxiosResponse
    throw new AxiosError("Request failed", "ERR_BAD_REQUEST", config, null, response)
}

beforeEach(() => {
    jest.resetAllMocks()
    window.history.pushState({}, "", "/")
    // No login cookie by default, so the backend says no one is logged in
    jest.mocked(getMe).mockRejectedValue(apiError("Invalid or expired token", 401))
    jest.mocked(logout).mockResolvedValue({} as never)
    jest.mocked(getCategories).mockResolvedValue([])
    jest.mocked(getSkills).mockResolvedValue({ data: [], page: 1, limit: 2, total: 0 })
})

describe("AuthProvider", () => {
    it("loads the current user from the login cookie", async () => {
        jest.mocked(getMe).mockResolvedValue(alice)

        renderWithAuth(<Navbar />)

        expect((await screen.findAllByRole("link", { name: "alice" })).length).toBeGreaterThan(0)
        expect(getMe).toHaveBeenCalledTimes(1)
    })

    it("shows the logged-out links when the backend rejects the cookie", async () => {
        renderWithAuth(<Navbar />)

        expect((await screen.findAllByRole("link", { name: "Log in" })).length).toBeGreaterThan(0)
        expect(getMe).toHaveBeenCalledTimes(1)
    })

    it("does not store the token in localStorage", async () => {
        jest.mocked(login).mockResolvedValue(token)
        loggedOutUntilLogin()
        renderWithAuth(<LoginPage />)

        fillLogin("alice", "password123")

        await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/"))
        expect(localStorage.length).toBe(0)
    })

    it("logs out, asking the backend to clear the cookie, and goes home", async () => {
        jest.mocked(getMe).mockResolvedValue(alice)
        renderWithAuth(<Navbar />)

        fireEvent.click((await screen.findAllByRole("button", { name: "Logout" }))[0])
        fireEvent.click(await screen.findByRole("button", { name: "Log out" }))

        expect((await screen.findAllByRole("link", { name: "Log in" })).length).toBeGreaterThan(0)
        expect(screen.queryByRole("link", { name: "alice" })).toBeNull()
        expect(logout).toHaveBeenCalledTimes(1)
        expect(mockReplace).toHaveBeenCalledWith("/")
    })

    it("logs out and goes to /login when the session expires", async () => {
        jest.mocked(getMe).mockResolvedValue(alice)
        renderWithAuth(<Navbar />)
        await screen.findAllByRole("link", { name: "alice" })

        await act(() => api.get("/saved-skills", { baseURL: "http://api.test", adapter: expiredSession }).catch(() => {}))

        expect((await screen.findAllByRole("link", { name: "Log in" })).length).toBeGreaterThan(0)
        expect(mockReplace).toHaveBeenCalledWith("/login")
    })

    it("sends the user back to the page they were on after the session expires", async () => {
        window.history.pushState({}, "", "/skills/7")
        jest.mocked(getMe).mockResolvedValue(alice)
        renderWithAuth(<Navbar />)
        await screen.findAllByRole("link", { name: "alice" })

        await act(() => api.get("/saved-skills", { baseURL: "http://api.test", adapter: expiredSession }).catch(() => {}))

        expect(mockReplace).toHaveBeenCalledWith("/login?next=%2Fskills%2F7")
    })

    it("keeps the user on the page when a save fails because the session expired", async () => {
        jest.mocked(getMe).mockResolvedValue(alice)
        renderWithAuth(<Navbar />)
        await screen.findAllByRole("link", { name: "alice" })

        await act(() => api.put("/skills/7", {}, { baseURL: "http://api.test", adapter: expiredSession }).catch(() => {}))

        expect(screen.getAllByRole("link", { name: "alice" }).length).toBeGreaterThan(0)
        expect(mockReplace).not.toHaveBeenCalled()
    })
})

describe("ProtectedLayout", () => {
    it("sends logged-out users to /login", async () => {
        renderWithAuth(<ProtectedLayout><p>Secret page</p></ProtectedLayout>)

        await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/login"))
        expect(screen.queryByText("Secret page")).toBeNull()
    })

    it("remembers the protected page in the login link", async () => {
        window.history.pushState({}, "", "/profile")

        renderWithAuth(<ProtectedLayout><p>Secret page</p></ProtectedLayout>)

        await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/login?next=%2Fprofile"))
    })

    it("shows the page to logged-in users", async () => {
        jest.mocked(getMe).mockResolvedValue(alice)

        renderWithAuth(<ProtectedLayout><p>Secret page</p></ProtectedLayout>)

        expect(await screen.findByText("Secret page")).toBeTruthy()
        expect(mockReplace).not.toHaveBeenCalled()
    })

    it("goes home, not to log in, when the user logs out on a protected page", async () => {
        window.history.pushState({}, "", "/profile")
        jest.mocked(getMe).mockResolvedValue(alice)
        renderWithAuth(
            <>
                <Navbar />
                <ProtectedLayout><p>Secret page</p></ProtectedLayout>
            </>
        )
        await screen.findByText("Secret page")

        fireEvent.click(screen.getAllByRole("button", { name: "Logout" })[0])
        fireEvent.click(await screen.findByRole("button", { name: "Log out" }))

        await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/"))
        expect(mockReplace).not.toHaveBeenCalledWith("/login?next=%2Fprofile")
    })

    it("waits for the user to load before deciding to redirect", async () => {
        const me = deferred<User>()
        jest.mocked(getMe).mockReturnValue(me.promise)

        renderWithAuth(<ProtectedLayout><p>Secret page</p></ProtectedLayout>)

        expect(screen.getByLabelText("Loading")).toBeTruthy()
        expect(screen.queryByText("Secret page")).toBeNull()
        expect(mockReplace).not.toHaveBeenCalled()

        await act(async () => me.resolve(alice))

        expect(await screen.findByText("Secret page")).toBeTruthy()
        expect(mockReplace).not.toHaveBeenCalled()
    })
})

describe("LoginPage", () => {
    it("logs in and goes home", async () => {
        jest.mocked(login).mockResolvedValue(token)
        loggedOutUntilLogin()
        renderWithAuth(<LoginPage />)

        fillLogin("alice", "password123")

        await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/"))
        expect(login).toHaveBeenCalledWith({ identifier: "alice", password: "password123" })
    })

    it("goes back to the page in ?next after logging in", async () => {
        window.history.pushState({}, "", "/login?next=%2Fskills%2F7")
        jest.mocked(login).mockResolvedValue(token)
        loggedOutUntilLogin()
        renderWithAuth(<LoginPage />)

        fillLogin("alice", "password123")

        await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/skills/7"))
    })

    it.each(["https://evil.test", "//evil.test", "/\\evil.test"])("ignores an outside ?next of %s", async (next) => {
        window.history.pushState({}, "", `/login?next=${encodeURIComponent(next)}`)
        jest.mocked(login).mockResolvedValue(token)
        loggedOutUntilLogin()
        renderWithAuth(<LoginPage />)

        fillLogin("alice", "password123")

        await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/"))
    })

    it("shows the backend error when logging in fails", async () => {
        jest.mocked(login).mockRejectedValue(apiError("Incorrect username or password", 401))
        renderWithAuth(<LoginPage />)

        fillLogin("alice", "wrong")

        expect((await screen.findByRole("alert")).textContent).toBe("Incorrect username or password")
        expect(mockReplace).not.toHaveBeenCalled()
    })

    it("disables the button while the login request is in flight", async () => {
        const request = deferred<Token>()
        jest.mocked(login).mockReturnValue(request.promise)
        loggedOutUntilLogin()
        renderWithAuth(<LoginPage />)

        fillLogin("alice", "password123")

        const button = await screen.findByRole<HTMLButtonElement>("button", { name: "Logging in..." })
        expect(button.disabled).toBe(true)

        await act(async () => request.resolve(token))

        await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/"))
        expect(screen.getByRole<HTMLButtonElement>("button", { name: "Log in" }).disabled).toBe(false)
    })
})

describe("auth pages for logged-in users", () => {
    it.each([
        ["LoginPage", LoginPage],
        ["RegisterPage", RegisterPage],
    ])("%s sends an already logged-in user home", async (_name, Page) => {
        jest.mocked(getMe).mockResolvedValue(alice)

        renderWithAuth(<Page />)

        await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/"))
        expect(login).not.toHaveBeenCalled()
        expect(register).not.toHaveBeenCalled()
    })
})

describe("RegisterPage", () => {
    it("disables the button while the account is being created", async () => {
        const request = deferred<User>()
        jest.mocked(register).mockReturnValue(request.promise)
        jest.mocked(login).mockResolvedValue(token)
        loggedOutUntilLogin()
        renderWithAuth(<RegisterPage />)

        fillRegister({ username: "alice", email: "alice@example.com", password: "password123", confirm: "password123" })

        const button = await screen.findByRole<HTMLButtonElement>("button", { name: "Creating account..." })
        expect(button.disabled).toBe(true)

        await act(async () => request.resolve(alice))

        await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/"))
    })

    it("creates the account, logs in, and goes home", async () => {
        jest.mocked(register).mockResolvedValue(alice)
        jest.mocked(login).mockResolvedValue(token)
        loggedOutUntilLogin()
        renderWithAuth(<RegisterPage />)

        fillRegister({ username: "alice", email: "alice@example.com", password: "password123", confirm: "password123" })

        await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/"))
        expect(register).toHaveBeenCalledWith({ username: "alice", email: "alice@example.com", password: "password123" })
        expect(login).toHaveBeenCalledWith({ identifier: "alice@example.com", password: "password123" })
    })

    it("stops when the passwords do not match", async () => {
        renderWithAuth(<RegisterPage />)

        fillRegister({ username: "newuser", email: "new@example.com", password: "password123", confirm: "different" })

        expect((await screen.findByRole("alert")).textContent).toBe("Passwords do not match")
        expect(register).not.toHaveBeenCalled()
        expect(login).not.toHaveBeenCalled()
    })

    it("requires a password of 8 to 128 characters, like the backend", () => {
        renderWithAuth(<RegisterPage />)

        const password = screen.getByLabelText<HTMLInputElement>("Password")
        expect(password.minLength).toBe(8)
        expect(password.maxLength).toBe(128)
        expect(password.required).toBe(true)
    })

    it("shows the backend error when registration fails", async () => {
        jest.mocked(register).mockRejectedValue(apiError("Username already taken"))
        renderWithAuth(<RegisterPage />)

        fillRegister({ username: "alice", email: "alice@example.com", password: "password123", confirm: "password123" })

        expect((await screen.findByRole("alert")).textContent).toBe("Username already taken")
        expect(login).not.toHaveBeenCalled()
        expect(mockReplace).not.toHaveBeenCalled()
        expect(screen.getByRole<HTMLButtonElement>("button", { name: "Create Account" }).disabled).toBe(false)
    })
})
