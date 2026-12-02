import { defineConfig } from "@playwright/test"

export default defineConfig({
    testDir: "./e2e",
    use: {
        // The Docker stack is served by Caddy over HTTPS. Point E2E_BASE_URL at
        // http://localhost:3000 to test against `npm run dev` instead.
        baseURL: process.env.E2E_BASE_URL ?? "https://localhost",
        // Caddy's local CA is not trusted by the test browser.
        ignoreHTTPSErrors: true,
    },
})
