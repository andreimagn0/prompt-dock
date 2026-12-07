import { AxiosError, AxiosHeaders, type AxiosAdapter, type AxiosResponse } from "axios"
import api, { getErrorMessage, isNotFoundError, setSessionExpiredHandler } from "@/api/api"
import { getSkills } from "@/api/skills"
import { getTags } from "@/api/tags"

function responseError(status: number, data: unknown) {
    const config = { headers: new AxiosHeaders() }
    const response = { status, statusText: "", data, headers: {}, config } as AxiosResponse
    return new AxiosError("Request failed", "ERR_BAD_RESPONSE", config, null, response)
}

describe("getErrorMessage", () => {
    it("returns a string detail from the backend", () => {
        expect(getErrorMessage(responseError(400, { detail: "Username already taken" }))).toBe("Username already taken")
    })

    it("returns the first message of a validation error list", () => {
        const detail = [{ msg: "Email is not valid" }, { msg: "Password too short" }]
        expect(getErrorMessage(responseError(422, { detail }))).toBe("Email is not valid")
    })

    it("falls back when a validation error list has no message", () => {
        expect(getErrorMessage(responseError(422, { detail: [] }))).toBe("Invalid input.")
    })

    it("explains when the server cannot be reached", () => {
        expect(getErrorMessage(new AxiosError("Network Error", "ERR_NETWORK"))).toBe("Can't reach the server.")
    })

    it("uses a generic message for responses without a detail", () => {
        expect(getErrorMessage(responseError(500, "<html>Internal error</html>"))).toBe("Something went wrong.")
    })

    it("uses a generic message for non-axios errors", () => {
        expect(getErrorMessage(new Error("boom"))).toBe("Something went wrong.")
        expect(getErrorMessage("boom")).toBe("Something went wrong.")
    })
})

describe("isNotFoundError", () => {
    it("is true only for axios 404 responses", () => {
        expect(isNotFoundError(responseError(404, { detail: "Not found" }))).toBe(true)
        expect(isNotFoundError(responseError(500, { detail: "Oops" }))).toBe(false)
        expect(isNotFoundError(new AxiosError("Network Error", "ERR_NETWORK"))).toBe(false)
        expect(isNotFoundError(new Error("Not found"))).toBe(false)
    })
})

describe("api request interceptor", () => {
    // Echo back the outgoing Authorization header instead of making a network call
    const echoAuth: AxiosAdapter = async (config) => ({
        data: config.headers.Authorization ?? null,
        status: 200, statusText: "OK", headers: {}, config,
    })

    it("refuses to send requests without an API base URL", async () => {
        await expect(api.get("/categories", { baseURL: "", adapter: echoAuth }))
            .rejects.toThrow("NEXT_PUBLIC_API_URL is not set")
    })

    it("sends the login cookie with every request", () => {
        expect(api.defaults.withCredentials).toBe(true)
    })

    it("does not attach an Authorization header", async () => {
        const res = await api.get("/categories", { baseURL: "http://api.test", adapter: echoAuth })

        expect(res.data).toBeNull()
    })

    it("supports a same-origin base path behind the HTTPS proxy", async () => {
        // In Docker the frontend is built with NEXT_PUBLIC_API_URL=/api/v1, so
        // requests stay on the page's https:// origin (no mixed content).
        expect(api.getUri({ baseURL: "/api/v1", url: "/categories" })).toBe("/api/v1/categories")

        const res = await api.get("/categories", { baseURL: "/api/v1", adapter: echoAuth })
        expect(res.status).toBe(200)
    })
})

describe("api response interceptor", () => {
    const failWith = (status: number, detail: string): AxiosAdapter => async (config) => {
        const response = { status, statusText: "", data: { detail }, headers: {}, config } as AxiosResponse
        throw new AxiosError("Request failed", "ERR_BAD_REQUEST", config, null, response)
    }

    afterEach(() => setSessionExpiredHandler(null))

    it("calls the session-expired handler when the login cookie runs out", async () => {
        const handler = jest.fn()
        setSessionExpiredHandler(handler)

        await expect(api.get("/users/me", { baseURL: "http://api.test", adapter: failWith(401, "Invalid or expired token") }))
            .rejects.toThrow()

        expect(handler).toHaveBeenCalledTimes(1)
        expect(handler).toHaveBeenCalledWith(false)
    })

    it("tells the handler when the expired request was a save", async () => {
        const handler = jest.fn()
        setSessionExpiredHandler(handler)

        await expect(api.put("/skills/1", {}, { baseURL: "http://api.test", adapter: failWith(401, "Invalid or expired token") }))
            .rejects.toThrow()

        expect(handler).toHaveBeenCalledWith(true)
    })

    it("ignores other errors, like a wrong password", async () => {
        const handler = jest.fn()
        setSessionExpiredHandler(handler)

        await expect(api.post("/auth/login", {}, { baseURL: "http://api.test", adapter: failWith(401, "Incorrect username/email or password") }))
            .rejects.toThrow()
        await expect(api.get("/skills/1", { baseURL: "http://api.test", adapter: failWith(404, "Skill not found.") }))
            .rejects.toThrow()

        expect(handler).not.toHaveBeenCalled()
    })
})

describe("skill discovery requests", () => {
    // Capture the URL each request would go to instead of sending it
    const urls: string[] = []
    const capture: AxiosAdapter = async (config) => {
        urls.push(api.getUri(config))
        const data = config.url === "/tags" ? [] : { data: [], page: 1, limit: 10, total: 0 }
        return { data, status: 200, statusText: "OK", headers: {}, config }
    }
    const defaults = { adapter: api.defaults.adapter, baseURL: api.defaults.baseURL }

    beforeEach(() => {
        urls.length = 0
        api.defaults.adapter = capture
        api.defaults.baseURL = "http://api.test"
    })

    afterEach(() => {
        api.defaults.adapter = defaults.adapter
        api.defaults.baseURL = defaults.baseURL
    })

    it("sends each tag as its own tag parameter", async () => {
        await getSkills({ search: "  email ", category_id: 2, tags: ["ai", "code-review"], sort: "rating", page: 2, limit: 10 })

        expect(urls).toEqual([
            "http://api.test/skills?search=email&category_id=2&tag=ai&tag=code-review&sort=rating&page=2&limit=10",
        ])
    })

    it("leaves out filters that aren't set", async () => {
        await getSkills({ search: "   ", tags: [] })

        expect(urls).toEqual(["http://api.test/skills"])
    })

    it("asks for popular tags with a limit", async () => {
        await getTags({ limit: 12 })

        expect(urls).toEqual(["http://api.test/tags?limit=12"])
    })
})
