import nextJest from "next/jest.js"

const createJestConfig = nextJest({ dir: "./" })

export default createJestConfig({
    testEnvironment: "jsdom",
    setupFilesAfterEnv: ["<rootDir>/src/__tests__/setup.ts"],
    moduleNameMapper: {
        "^@/(.*)$": "<rootDir>/src/$1",
    },
    testMatch: ["**/*.test.{ts,tsx}"],

    // Coverage configuration
    collectCoverage: false,
    collectCoverageFrom: [
        "src/**/*.{ts,tsx}",
        "!src/**/*.test.{ts,tsx}",
        "!src/**/__tests__/**",
        "!src/**/test-utils/**",
        "!src/**/*.d.ts",
    ],
    coverageDirectory: "coverage",
    coverageReporters: ["text", "text-summary", "lcov"],
})