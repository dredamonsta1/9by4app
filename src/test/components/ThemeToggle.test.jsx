import React from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import ThemeToggle from "../../components/ThemeToggle/ThemeToggle";
import { THEME_KEY } from "../../utils/theme";

const mockSystem = (light) => {
  window.matchMedia = vi.fn().mockImplementation((q) => ({
    matches: light && q.includes("light"), media: q,
    addEventListener: vi.fn(), removeEventListener: vi.fn(),
  }));
};

beforeEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.theme;
  mockSystem(true);
});

afterEach(() => vi.unstubAllEnvs());

describe("ThemeToggle", () => {
  it("is hidden, and the site stays dark, while light mode is off", () => {
    vi.stubEnv("VITE_LIGHT_MODE", "false");
    const { container } = render(<ThemeToggle />);
    expect(container).toBeEmptyDOMElement();
    expect(document.documentElement.dataset.theme).toBe("dark");
  });

  it("follows a light phone on System, then steps to Light, Dark and back", () => {
    vi.stubEnv("VITE_LIGHT_MODE", "true");
    render(<ThemeToggle />);
    const button = screen.getByRole("button", { name: /Theme: System/ });
    expect(document.documentElement.dataset.theme).toBe("light");

    fireEvent.click(button);
    expect(screen.getByRole("button", { name: /Theme: Light/ })).toBeInTheDocument();
    expect(localStorage.getItem(THEME_KEY)).toBe("light");

    fireEvent.click(button);
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(localStorage.getItem(THEME_KEY)).toBe("dark");

    fireEvent.click(button);
    expect(screen.getByRole("button", { name: /Theme: System/ })).toBeInTheDocument();
    expect(localStorage.getItem(THEME_KEY)).toBeNull();
    expect(document.documentElement.dataset.theme).toBe("light");
  });

  it("keeps a saved Dark choice on a light phone", () => {
    vi.stubEnv("VITE_LIGHT_MODE", "true");
    localStorage.setItem(THEME_KEY, "dark");
    render(<ThemeToggle />);
    expect(document.documentElement.dataset.theme).toBe("dark");
  });
});
