import { fireEvent, render, screen } from "@testing-library/react"
import { ThemeProvider } from "@/components/theme-provider"
import { ThemeToggle } from "@/components/layout/ThemeToggle"

// The test browser (jsdom) has no matchMedia, which next-themes uses to read the system theme.
beforeAll(() => {
    window.matchMedia = jest.fn().mockReturnValue({
        matches: false,
        addListener: jest.fn(),
        removeListener: jest.fn(),
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
        
    })
})

test("toggle switches to dark and saves the choice", () => {
    render(
        <ThemeProvider>
            <ThemeToggle />
        </ThemeProvider>
    )

    fireEvent.click(screen.getByRole("button", { name: "Toggle theme" }))

    expect(document.documentElement.classList.contains("dark")).toBe(true)
    expect(localStorage.getItem("theme")).toBe("dark")
})